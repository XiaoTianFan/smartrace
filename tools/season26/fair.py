import numpy as np
import osqp
from scipy import sparse
from scipy.ndimage import maximum_filter1d

def fair(path,width):
    """Bound the curvature of inner kerbs without changing the measured width.
    Model a small translation of each 1 m knot in Cartesian map coordinates.
    Trust the registered line except within 55 m of a near cusp. Penalize
    acceleration and jerk of the correction. Re-linearize curvature five
    times, so a wider verge cannot turn into a self-intersecting polygon."""
    n=len(path)
    d=np.arange(n)
    roll=sparse.csr_matrix((np.ones(n),(d,(d+1)%n)),shape=(n,n))
    d1=(roll-roll.T)/2
    d2=roll+roll.T-2*sparse.eye(n)
    def project(mat,v):
        return sparse.hstack([mat.multiply(u[:,None]) for u in (v.real,v.imag)],format='csc')
    def curvature(z):
        v=d1@z
        speed=abs(v)
        t=v/speed
        acc=d2@z
        k=((1j*t).conj()*acc).real/speed**2
        g1=(-1j*acc)/speed**3-3*k*t/speed
        g2=1j*t/speed**2
        return k,g1,g2
    k=curvature(path)[0]
    active=maximum_filter1d(abs(k)*width*.5,111,mode='wrap')>.69
    if not active.any():return path
    fix=np.flatnonzero(np.tile(active,2))
    mask=np.flatnonzero(maximum_filter1d(active,5,mode='wrap'))
    d3=(roll-sparse.eye(n))@d2
    H=sparse.eye(n)+2**2*(d1.T@d1)+4**4*(d2.T@d2)+4**6*(d3.T@d3)
    H=sparse.block_diag([H,H],format='csc')[fix][:,fix]
    z=np.zeros(2*n)
    cap=2*.68/width[mask]
    for _ in range(6):
        p=path+z[:n]+1j*z[n:]
        k,a,b=curvature(p)
        A=project(d1,a)+project(d2,b)
        A=A[mask][:,fix].tocsc()
        offset=A@z[fix]-k[mask]
        solver=osqp.OSQP()
        solver.setup(H,np.zeros(len(fix)),A,offset-cap,offset+cap,
                     eps_abs=2e-6,eps_rel=2e-6,polishing=True,verbose=False,max_iter=16000)
        res=solver.solve(raise_error=False)
        if res.info.status_val!=1:raise ValueError(res.info.status)
        z[fix]=res.x
    p=path+z[:n]+1j*z[n:]
    assert max(abs(p-path))<3.0
    return p
