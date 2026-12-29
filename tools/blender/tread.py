"""Bake a seamless worn slick surface with independent shoulder and crown.
R holds relative albedo, G holds roughness, B holds multiscale relief.
Run in Blender with the same NumPy install used for the vertex light bake.
"""
import bpy
from pathlib import Path
import numpy as np
OUT=Path(__file__).resolve().parents[2]/'public'/'drive'/'tread.webp'
W,H=1024,256
rng=np.random.default_rng(327)
v,u=np.mgrid[0:H,0:W]
d=np.abs((v+.5)/H-.5)
def saturate(x):
    return np.maximum(0,np.minimum(1,x))
def filtered(x,y):
    # Periodic along the rolling direction, filtered in the spatial domain.
    a=rng.standard_normal((H,W))
    def kernel(k,size):return np.exp(-.5*(2*np.pi*k*size)**2)
    spectrum=np.fft.rfft2(a)
    spectrum*=kernel(np.fft.rfftfreq(W),x)*kernel(np.fft.fftfreq(H),y)[:,None]
    n=np.fft.irfft2(spectrum)
    return n/np.std(n)
def gauss(dist,sigma):return np.exp(-.5*(dist/sigma)**2)
tread=saturate((.335-d)/.073)
shoulder=gauss(.32-d,.032)
grain=filtered(.18,.18)
shear=filtered(6,.56)
scuff=filtered(27,1.6)
shoulder_scuff=filtered(8,1.1)
long=filtered(66,5.8)
scratch=saturate((filtered(18,.32)-1.64)*2)
marbles=saturate((filtered(1.8,.7)+filtered(6,1.4)*.44-1.86)*2)
mould=gauss(.417-d,.0018)+gauss(.388-d,.0023)
wear=tread*(.37*shear+.29*scuff+.24*long+.42*scratch-1.2*marbles)
wear+=.23*grain+shoulder*(.49*shoulder_scuff+.34*marbles)+.31*mould
albedo=saturate(.61+.115*tread+.22*wear+.068*shoulder)
rough=saturate(.655-.107*tread+.136*wear+.046*shoulder)
height=saturate(.5+.05*grain+.098*wear+.09*marbles-.051*scratch+.09*mould)
image=bpy.data.images.new('Tread atlas',width=W,height=H,alpha=False)
image.colorspace_settings.name='Non-Color'
rgba=np.stack([albedo,rough,height,np.ones_like(v)],axis=2).astype('float32')
image.pixels.foreach_set(rgba.ravel())
image.update()
image.filepath_raw=str(OUT)
image.file_format='WEBP'
image.save(quality=91)
print('Wrote',OUT,OUT.stat().st_size,flush=True)
