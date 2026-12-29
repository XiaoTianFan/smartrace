"""Reproducible scalar maps for the racing surface, fencing and distant seats.
Only physical channels are synthesized. Albedo and normal photographs are CC0.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
from pathlib import Path
import struct,zlib
root=Path(__file__).resolve().parents[2]/'public'/'drive'
def png(key,pixel):
    def u(x):return struct.pack('>I',x)
    def chunk(tag,data):return u(len(data))+tag+data+u(zlib.crc32(tag+data))
    h,w=pixel.shape[:2]
    channel=0 if pixel.ndim==2 else 2
    payload=b''.join(b'\0'+row.tobytes() for row in pixel.astype(np.uint8))
    (root/(key+'.png')).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',u(w)+u(h)+bytes([8,channel,0,0,0]))+chunk(b'IDAT',zlib.compress(payload,9))+chunk(b'IEND',b''))
rng=np.random.default_rng(83)
y,x=np.mgrid[:512,:384];x=(x/384-.5)*12;y=y/512*np.pi*2
def noise(ay,ax):
    field=gaussian_filter(rng.standard_normal(x.shape),(ay,ax),mode='wrap')
    return field/field.std()
wear=.23*np.exp(-abs(x/1.84)**2.6)
wear+=.048*noise(10,6)+.023*noise(10,.25)
for i in [-1,1]:
    for j in range(5):
        dx=x-i*.757-.16*np.sin(y*(j+1)+j*.7)-.031*(j-3)
        wear+=np.exp(-(dx/.132)**4)*(.035+.029*np.cos(3*y+j))
    for j in range(16):
        offset=rng.uniform(-4,4);end=rng.uniform(-3,3)
        dx=x-offset-.49*np.sin(y+end)-i*.765
        wear+=(np.exp(-((dx/.095)**6))*(np.maximum(0,np.sin(y+end))**6))*.17
wear*=np.minimum(1,np.maximum(0,(6-abs(x))/1.5))
png('rubber',np.clip(np.round((1-wear)*80)*3,73,255))
y,x=np.mgrid[:256,:512]
d=np.minimum(np.abs((x+y+8)%16-8),np.abs((x-y+8)%16-8))
png('mesh',np.clip((1.8-d)*175,0,255))
# Staggered rows with gaps, highlights and cast shadows, for distant seating.
y,x=np.mgrid[:128,:512]
s=(((x+4*(y//10))//8)%64 + 64*(y//10)%512)
seats=rng.choice([.32,.44,.50,.68,.9,.95,1.06,1.26],512)
tint=rng.choice([.72,.93,.97,1.11],(512,3))
shade=np.where(y%10<3,.45,np.where(y%10==3,1,.75))
png('seating',np.clip(tint[s]*(seats[s]*shade*255)[:,:,None],0,255))
