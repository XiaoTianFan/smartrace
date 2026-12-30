"""Prepare one-shot and looping samples for SmartRace's Web Audio renderer.
Usage: python tools/audio/prepare.py <directory of 48 kHz PCM source effects>
The station maps are made separately with tools/circuits/acoustics.py.
"""
import argparse
import struct
import wave
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.ndimage import gaussian_filter1d

ROOT = Path(__file__).resolve().parents[2]
RATE = 48000


def read(folder, name, start, end, low, high):
    with wave.open(str(folder / (name + '.wav'))) as f:
        assert f.getsampwidth() == 2 and f.getframerate() == RATE
        pairs = np.frombuffer(f.readframes(f.getnframes()), '<i2').reshape(-1, f.getnchannels())
    x = pairs[round(start*RATE):round(end*RATE)].mean(axis=1)/32768.
    return signal.sosfiltfilt(signal.butter(5, [low, high], fs=RATE, btype='band', output='sos'), x)


def join(x, n, coherent=False):
    # Crossfade the head into the tail, then start at the first dry sample.
    # The next frame at the loop seam is its actual recorded neighbour.
    t = np.linspace(0, .5*np.pi, n)
    exponent = 2 if coherent else 1
    return np.r_[x[n:-n], x[-n:] * np.cos(t)**exponent + x[:n] * np.sin(t)**exponent]


def engine(folder, name, start, end, band, order, size, overlap):
    """Remove the recorded RPM sweep by tracking the dominant firing order.
    One angular period always represents 720 crank degrees. Other mechanical
    and induction components retain their timing relative to combustion.
    """
    x = read(folder, name, start, end, 36, band[0]*size/order*.445)
    narrow = signal.sosfiltfilt(signal.butter(3, band, fs=RATE, btype='band', output='sos'), x)
    angle = np.unwrap(np.angle(signal.hilbert(narrow)))/(2*np.pi*order)
    # A slowly varying rotation estimate preserves the cylinder jitter.
    # Suppress outliers where two exhaust harmonics approach each other.
    phase = angle[::48]
    trend = np.linspace(phase[0], phase[-1], len(phase))
    phase = trend + gaussian_filter1d(phase-trend, 23)
    mid = np.gradient(phase)[75:-75]
    assert min(mid)>band[0]*.87/order/1000 and max(mid)<band[1]*1.09/order/1000
    cycles = int(phase[-66]-phase[65])
    order_grid = np.arange(cycles*size)/size + phase[65]
    samples = np.interp(order_grid, phase, np.arange(len(phase))*48)
    y = np.interp(samples, np.arange(len(x)), x)
    y = join(y, overlap*size, True)
    print(name, 'recorded crank speed', round(120000*min(mid)), 'to', round(120000*max(mid)), 'rpm')
    return y


def bed(folder, name, start, end, rate, low, overlap):
    x = read(folder, name, start, end, low, .433*rate)
    # Soften isolated thumps on the raw contact mic. Tyre load, wheel
    # impact and braking levels are controlled independently in the replay.
    rms = np.sqrt(gaussian_filter1d((x*x).reshape(-1,48).mean(1), 48))
    x *= np.repeat((np.median(rms)/np.maximum(.0001, rms)).clip(.34,2.35)**.72, 48)
    return join(signal.resample_poly(x, rate, RATE), round(rate*overlap))


def click(folder, start, end):
    x = signal.resample_poly(read(folder,'shift',start,end,55,10200),1,2)
    x *= signal.windows.tukey(len(x),.15)
    return x


def export(folder, output):
    parts = []
    def add(name, rate, y, hit=False):
        y = y - y.mean()
        y = y * (.96 / max(abs(y)) if hit else .164 / np.std(y))
        # Round occasional outliers. Keep the normal range linear.
        a = np.maximum(0,abs(y)-.71)
        y = np.sign(y)*(np.minimum(abs(y),.71)+.28*np.tanh(a/.28))
        assert np.isfinite(y).all() and max(abs(y)) < 1
        if not hit:
            assert abs(y[0]-y[-1]) < max(abs(np.diff(y)))
        print(name, len(y), 'RMS %.2f dB' % (20*np.log10(np.std(y))))
        if len(parts)<3:
            # Preserve engine partials and angular detail at full precision.
            pcm = np.rint(y*32767).astype('<i2')
        else:
            # The stochastic layers use square-root companding. Unpack
            # once at initialization with a small integer lookup table.
            pcm = np.rint(np.sqrt(abs(y))*127).astype(np.uint8)
            check = (pcm.astype(float)/127)**2
            snr = 20*np.log10(np.std(y)/np.std(abs(y)-check))
            assert snr>32
            print('  converted signal/noise %.1f dB'%snr)
            pcm[y<0] |= 128
        parts.append((name, rate, len(y), pcm))
    # Engine rate is angular samples per 720-degree cycle. The remaining
    # layers use samples per second. All offsets are integral PCM frames.
    add('v6', 256, engine(folder, 'formula', 1.14,3.48, [433,494],6,256,27))
    add('v8', 448, engine(folder, 'gt', 1.44,3.78, [207,268],8,448,11))
    add('i4', 480, engine(folder, 'cup', 1.86,4.79, [357,410],8,480,29))
    add('scrub', 20000, bed(folder,'scrub',1.38,4.55,20000,220,.56))
    add('rotor', 18000, bed(folder,'rotor',.80,3.53,18000,185,.43))
    add('road', 12000, bed(folder,'road',3.60,6.76,12000,50,.56))
    add('crowd', 12000, bed(folder,'crowd',.10,12.89,12000,112,1.59))
    add('up', 24000, click(folder,4.19,4.46),True)
    add('down', 24000, click(folder,.535,.842),True)
    add('overrun', 12000, bed(folder,'overrun',1.38,4.63,12000,60,.31))
    add('air', 8000, bed(folder,'air',.73,5.54,8000,33,.57))
    add('gravel', 22000, bed(folder,'gravel',.13,2.19,22000,300,.27))
    # One download. The worklet needs no external codecs or seek table.
    content=bytearray(struct.pack('<4sI',b'SRB2',len(parts)))
    for name,rate,frames,pcm in parts:
        content += struct.pack('<8sII',name.encode(),rate,frames)
    assert len(content)+2*sum(p[2] for p in parts)<=1048576
    for _,_,_,pcm in parts:
        content += pcm.tobytes()
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes(content)
    print('Wrote',output,len(content),'bytes')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('--out',type=Path,default=ROOT/'public/drive/sound/paddock.srb')
    args=parser.parse_args()
    export(args.source,args.out)
