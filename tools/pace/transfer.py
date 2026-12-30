"""Learn broad road placement from bends and a geometry-only path.

Three logistic fits per omitted venue. Use signed features and no intercept
for direction. The two magnitude fits use absolute features and a constant,
so reflecting a road reverses the side while retaining the lane depth.
No track ID, straight distance
from the start, driver name or simulated time is a predictor. Overlapping
stations are correlated, so score predictions on whole unseen circuits.
"""

from typing import NamedTuple

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import minimize

from solve import Plan

RIDGE = 5.0
MARGIN = 1.25
OFFSETS = [
    -450,
    -320,
    -220,
    -160,
    -120,
    -95,
    -75,
    -55,
    -40,
    -25,
    -12,
    0,
    12,
    25,
    40,
    55,
    75,
    95,
    120,
    160,
    220,
    320,
    450,
]


def bend_features(road):
    """Signed heading changes at three smoothing scales and up to 450 m away."""
    heading = road[:, 8] - 1j * road[:, 7]
    x = []
    for width in [12, 38, 85]:
        avg = gaussian_filter1d(heading, width, mode="wrap")
        k = np.angle(np.roll(avg, -1) / np.roll(avg, 1)) / 2
        for delta in OFFSETS:
            if abs(delta) > 220 and width < 20:
                continue
            x.append(np.arcsinh(np.roll(k, -delta) * 110))
    return np.array(x).T[::5]


def features(road, car, warm=None):
    """The geometry path solves a width-constrained curvature problem.
    It never sees video labels or observed speeds. Using the same Formula
    width for all classes keeps the predictor independent of the time solve.
    """
    plan = Plan(road, car, 5.65, 0.325)
    if warm is None:
        warm, _ = plan.smooth()
    assert len(warm) == plan.n
    points = plan.eval @ plan.polygon(np.asarray(warm))
    offset = ((points - plan.road[:, 1:3]) * plan.road[:, 7:9]).sum(axis=1)
    space = np.where(offset > 0, plan.corridor[:, 0], plan.corridor[:, 1])
    prior = np.interp(
        plan.raw[:, 0], plan.road[:, 0], offset / space, period=plan.length
    )
    nearby = [np.roll(prior, -d)[::5] for d in (0, -105, -50, -25, 25, 50, 105)]
    return np.column_stack([bend_features(plan.raw), *nearby])


def train(X, y):
    rows = y != 0
    design = X[rows] * y[rows, None]

    def objective(theta):
        logits = -design @ theta
        nll = np.logaddexp(0, logits)
        gradient = -np.exp(logits - nll) @ design + 2 * RIDGE * theta
        return nll.sum() + RIDGE * (theta @ theta), gradient

    fit = minimize(objective, np.zeros(design.shape[1]), jac=True, method="L-BFGS-B")
    if not fit.success:
        raise RuntimeError(fit.message)
    return fit.x


class Model(NamedTuple):
    side: np.ndarray
    edge: np.ndarray
    middle: np.ndarray


def magnitude(X):
    return np.column_stack([np.ones(len(X)), np.abs(X)])


def fit(X, lanes):
    even = magnitude(X)
    return Model(
        train(X, np.sign(lanes)),
        train(even, np.where(abs(lanes) == 2, 1, -1)),
        train(even, np.where(lanes == 0, 1, -1)),
    )


def classify(X, model, depth=True):
    side = X @ model.side
    sure = np.abs(side) >= MARGIN
    vote = np.where(sure, np.sign(side), np.nan)
    if depth:
        even = magnitude(X)
        vote = np.where(even @ model.edge >= 0, 2 * vote, vote)
        vote = np.where(~sure & (even @ model.middle >= 0), 0, vote)
    return vote


def consensus(votes):
    """At least 80% must agree on direction. The stronger edge band
    needs a separate 80% agreement on proximity *and* direction.
    Ambiguous transitions stay open for the optimizer.
    """
    votes = np.asarray(votes)
    need = int(np.ceil(0.8 * len(votes)))
    choice = np.full(votes.shape[1], np.nan)
    for sign in [-1, 1]:
        choice[(np.sign(votes) == sign).sum(axis=0) >= need] = sign
        choice[(votes == sign * 2).sum(axis=0) >= need] = sign * 2
    choice[(votes == 0).sum(axis=0) >= need] = 0
    return choice
