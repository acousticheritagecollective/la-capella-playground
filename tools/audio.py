import soundfile as sf,numpy as np,glob,json
from scipy.signal import butter,sosfiltfilt,minimum_phase
import scipy.signal as ss
x,fs=sf.read(glob.glob('raw/irs/*/*.wav')[0])
# 1) strip direct sound + floor bounce (first ~10 ms), keep timeline (t=0 = direct arrival)
on=14;y=x[on:].copy();a,b=int(.009*fs),int(.017*fs);w=np.zeros(len(y));w[b:]=1;w[a:b]=.5-.5*np.cos(np.pi*np.arange(b-a)/(b-a));y*=w[:,None]
y[-int(.25*fs):]*=(.5+.5*np.cos(np.pi*np.arange(int(.25*fs))/int(.25*fs)))[:,None]
s=butter(4,20,'high',fs=fs,output='sos');y=ss.sosfilt(s,y,axis=0)
# noise: attenuate HF noise floor after the 4k+ decay has reached it (fade >5 kHz after 3.2 s)
hp=butter(4,5000,'high',fs=fs,output='sos');h=sosfiltfilt(hp,y,axis=0);t=np.arange(len(y))/fs;g=np.clip((t-2.4)/.8,0,1)[:,None];y-=h*g
# 2) calibrate: reverberant energy re. direct at 1 m (Barron: 312 T/V), loudspeaker Q~2.2
T,V,Q=4.7,3300.,2.2
bp=butter(3,[354,2828],'band',fs=fs,output='sos');e=(sosfiltfilt(bp,y[:,0])**2).sum();bw=(2828-354)/(fs/2)
target=312*T/V/Q*bw;k=np.sqrt(target/e);y*=k;print('gain',k,'peak',np.abs(y).max(),'Er/E1m dB',10*np.log10(312*T/V/Q))
# 3) balloon EQ: late spectrum should follow T(f) for a flat source
f0=np.array([63,125,250,500,1000,2000,4000,8000,12000]);Tf=np.array([6.9,5.7,6.1,5.5,4.7,3.8,2.6,1.45,.9])
L=[]
for fc in f0:
    s=butter(3,[fc/2**.25,min(fc*2**.25,fs*.48)],'band',fs=fs,output='sos');z=sosfiltfilt(s,y[:,0]);L.append(10*np.log10((z**2).sum()/(fc*(2**.25-2**-.25))))
L=np.array(L);want=10*np.log10(Tf);eq=want-L;eq-=eq[[3,4,5]].mean();print('raw EQ dB',dict(zip(f0.tolist(),eq.round(1))))
eq=np.clip(eq,-8,8);f=np.fft.rfftfreq(4096,1/fs);E=np.interp(np.log2(np.maximum(f,20)),np.log2(f0),eq);E[f>14000]=E[f>14000]-np.clip((f[f>14000]-14000)/2000,0,1)*8
mag=10**(E/20);c=np.fft.irfft(np.log(mag));c[1:2048]*=2;c[2049:]=0;hm=np.fft.irfft(np.exp(np.fft.rfft(c)))[:768];hm*=np.r_[np.ones(512),.5+.5*np.cos(np.pi*np.arange(256)/256)]
json.dump([round(float(v),6) for v in hm],open('app/assets/eq.json','w'))
y=y[:int(5.9*fs)];pk=np.abs(y).max();sf.write('app/assets/ir.flac',y/pk*.98,fs,subtype='PCM_24');print('scale',pk/.98)
# steps
z,fz=sf.read(glob.glob('raw/steps/*/*.wav')[0]);on=[.02,1.035,2.2,3.45,4.79,6.09];L_=int(.5*fz);out=[]
for o in on:
    i=int(o*fz);seg=z[i:i+L_].copy();pk_=np.argmax(np.abs(seg)>.1*np.abs(seg).max());st=max(0,pk_-int(.004*fz));seg=z[i+st:i+st+L_].copy();seg=np.pad(seg,(0,L_-len(seg)));seg[:96]*=np.linspace(0,1,96);n=int(.16*fz);seg[-n:]*=.5+.5*np.cos(np.pi*np.arange(n)/n)
    seg*=.12/np.sqrt((seg[:int(.2*fz)]**2).mean());out.append(seg)
s=np.concatenate(out);print('steps peak',np.abs(s).max());s=s/np.abs(s).max()*.95;sf.write('app/assets/steps.flac',s,fz,subtype='PCM_16')
json.dump(dict(irScale=pk/.98,T=T,V=V,stepLen=L_/fz,steps=6),open('app/assets/audio.json','w'))
