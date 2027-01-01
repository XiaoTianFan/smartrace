"""Independent check of the car-channel clock with the broadcast XY feed.

We fit an entire lap using translation, heading, uniform scale, progress at
the control line and the *relative* delay of the two feeds. No simulated lap,
apex positions, video cues, pedal events or speed-trap readings enter the fit.
Absolute positions and inferred tyre contact are not used as lane evidence.
"""
from functools import lru_cache
import json
import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.interpolate import CubicSpline
from scipy.optimize import least_squares
from registration import Window
from pull import ROOT


@lru_cache(2)
def geometry(layout):
    path=ROOT/'qa/pace/roads'/(layout+'-forward-road.json')
    road=np.array(json.loads(path.read_bytes())['road'])
    z=road[:,1]+1j*road[:,2]
    curve=CubicSpline(np.arange(len(z)+1),np.r_[z,z[0]],bc_type='periodic')
    return len(z),curve,curve.derivative()


def measure(raw,layout,lap):
    length,axis,tangent=geometry(layout)
    feed=Window(raw)
    end=lap['lap_duration']
    t,v=np.array(sorted((t,row['speed']) for t,row in feed.rows(lap,'car_data'))).T
    times,x,y=np.array(sorted((t,row['x'],row['y']) for t,row in feed.rows(lap,'location')
                              if .25<t<end-.25)).T
    points=(x+1j*y)/10
    origin=points.mean()
    points-=origin
    along=cumulative_trapezoid(v/3.6,t,initial=0)
    along-=np.interp(0,t,along)
    station=CubicSpline(t,along*length/np.interp(end,t,along))
    rate=station.derivative()
    nominal=axis(station(times))
    scale=np.vdot(points,nominal-nominal.mean())/np.vdot(points,points)
    center=nominal.mean()

    def residual(params):
        a,b,dx,dy,phase,delay=params
        err=points*(a+1j*b)+(dx+1j*dy)-axis(station(times+delay)-phase)
        return np.r_[err.real,err.imag]

    def jacobian(params):
        phase,delay=params[-2:]
        q=tangent(station(times+delay)-phase)
        one=np.ones(len(points))
        matrix=np.array([points,points*1j,one,one*1j,q,-q*rate(times+delay)]).T
        return np.r_[matrix.real,matrix.imag]

    result=least_squares(residual,[scale.real,scale.imag,center.real,center.imag,0.,0.],
                         jac=jacobian,loss='soft_l1',f_scale=4,
                         bounds=([-np.inf]*5+[-.85],[np.inf]*5+[.85]))
    phase,delay=result.x[-2:]
    rms=np.linalg.norm(result.fun)/np.sqrt(len(times))
    # Measure the implied crossing even if it is a little outside the few
    # samples at the start of the window. Reject extrapolated candidates.
    use=result.success and t[0]<-.2 and station(t[0])<=phase<=station(t[-1]) and abs(delay)<.84
    return dict(phase=phase,delay=delay,rms=rms,crossing=np.interp(phase,station(t),t),
                distance=station,valid=use,origin=origin,transform=result.x[:4])


def compare(measurements,grid,errors,primary):
    """Break a poorly constrained timing fit with a whole-lap measurement.

    Require four or more reliable position traces, a discrepancy exceeding one
    chart bin and a median absolute deviation under half a bin. Test only the
    midpoint. The three-gate error budget is 1/4 of a 1 km/h reporting step.
    """
    good=[m for m in measurements if m['valid'] and m['rms']<10.]
    report=dict(traces=len(good),locationS='',relativeDelayS='',offsetM='',madM='',
                residualM='',midpointS='',sensorCostKph='',adjusted=0)
    if len(good)<4:
        return primary,report
    center=np.median([m['crossing']-m['correction'] for m in good])
    midpoint=int(np.argmin(abs(grid-(grid[primary]+center)/2)))
    diffs=np.array([m['phase']-float(m['distance'](grid[primary]+m['correction'])) for m in good])
    offset=np.median(diffs)
    mad=np.median(abs(diffs-offset))
    cost=np.nanmean(errors[:,midpoint])-np.nanmean(errors[:,primary])
    take=abs(offset)>20 and mad<=10 and cost<=.25 and abs(center)<=.8
    report.update(locationS=center,relativeDelayS=np.median([m['delay'] for m in good]),
                  offsetM=offset,madM=mad,residualM=np.median([m['rms'] for m in good]),
                  midpointS=grid[midpoint],sensorCostKph=cost,adjusted=int(take))
    return (midpoint if take else primary),report
