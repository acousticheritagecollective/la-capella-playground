import numpy as np,cv2,pickle
rng=np.random.default_rng(3)
def fbm(h,w,scales,amps,seed):
    r=np.random.default_rng(seed);o=np.zeros((h,w),'f4')
    for s,a in zip(scales,amps):
        n=r.standard_normal((max(2,int(h/s)+3),max(2,int(w/s)+3))).astype('f4');o+=a*cv2.resize(n,(w,h),interpolation=cv2.INTER_CUBIC)
    return o
# --- floor palette from the scan
f=cv2.resize(cv2.imread('work/o_floor2.png'),None,fx=.2,fy=.2,interpolation=cv2.INTER_AREA).astype('f4')
P=200;W,H=38.0,10.5
z0=lambda z:int((z+19.9)*200); x0=lambda x:int((9.3+0)*0+ (9.3-x)*0)
pal=[]
m=(f.sum(2)>60);bl=np.dstack([cv2.GaussianBlur(f[...,c]*m,(0,0),44) for c in range(3)])/(cv2.GaussianBlur(m.astype('f4'),(0,0),44)+1e-3)[...,None]
d=f/np.maximum(bl,8)
sm=cv2.resize(d,None,fx=1/5,fy=1/5,interpolation=cv2.INTER_AREA);mm=cv2.resize(cv2.erode(m.astype('u1'),np.ones((11,11))),(sm.shape[1],sm.shape[0]),interpolation=cv2.INTER_NEAREST)>0
c=sm[mm];sat=c.max(1)/c.min(1);c=c[(sat<1.25)&(c.mean(1)>.55)&(c.mean(1)<1.5)];print('palette',len(c),np.percentile(c.mean(1),[5,50,95]))
base=np.array((98,111,121),'f4')*1.08   # BGR slab mean
px=160;h,w=int(H*px),int(W*px);img=np.zeros((h,w,3),'f4');joint=np.zeros((h,w),'f4');hgt=np.zeros((h,w),'f4')
z=0.
grain=fbm(h,w,[2,5,14,40],[.45,.4,.35,.35],1);stain=fbm(h,w,[60,160,420],[.5,.7,.9],2);spk=rng.standard_normal((h,w)).astype('f4')
xx=np.arange(w);wob=fbm(h,w,[30,90],[1.,1.3],7)
yy,xxg=np.mgrid[:h,:w].astype('f4');
mapz=xxg+wob*.7;mapx=yy+fbm(h,w,[30,90],[1.,1.3],8)*.7
sid=0;lab=np.zeros((h,w),np.int32);edge=np.zeros((h,w),'f4')
while z<W:
    p=rng.choice([.30,.34,.37,.40,.44],p=[.15,.25,.3,.2,.1]);x=-rng.random()*.5
    while x<H:
        l=rng.uniform(.38,.95)
        a0,a1,b0,b1=int(max(z*px,0)),int(min((z+p)*px,w)),int(max(x*px,0)),int(min((x+l)*px,h))
        if b1>b0 and a1>a0:
            sid+=1;lab[b0:b1,a0:a1]=sid
            zz=np.minimum(np.arange(a0,a1)-z*px,(z+p)*px-np.arange(a0,a1));xz=np.minimum(np.arange(b0,b1)-x*px,(x+l)*px-np.arange(b0,b1));edge[b0:b1,a0:a1]=np.minimum(zz[None],xz[:,None])
        x+=l
    z+=p
mz,mx=mapz.clip(0,w-1),mapx.clip(0,h-1)
lab=cv2.remap(lab.astype('f4'),mz,mx,cv2.INTER_NEAREST).astype(int);edge=cv2.remap(edge,mz,mx,cv2.INTER_LINEAR)
cols=c[rng.integers(0,len(c),sid+1)];mu_=cols.mean(1,keepdims=True);cols=(1+(mu_-1)*.72)*np.clip(1+(cols/mu_-1)*.38,.93,1.07);cols*=base;
tilt=rng.standard_normal((sid+1,));img=cols[lab]
g=grain*.055+spk*.022;img*=(1+g+stain*.05)[...,None]
# worn darker blotches
bl=np.clip(fbm(h,w,[25,70,180],[.6,.8,1.],11)-1.1,0,1.2);img*=(1-.22*bl)[...,None]
j=np.clip(1-(edge-.6)/1.6,0,1);halo=np.clip(1-edge/9,0,1)
jc=(fbm(h,w,[200,500],[1,1],12)>.2);jc=cv2.GaussianBlur(jc.astype('f4'),(0,0),30)[...,None]
jcol=jc*np.array((128,141,150),'f4')+(1-jc)*np.array((62,71,79),'f4')
img=img*(1-.10*halo[...,None]);img=img*(1-.85*j[...,None])+jcol*.85*j[...,None]
# floor boxes at scanned positions (z,x local)
for (zz,xx0) in [(-17.8,3.3),(-12.3,3.2),(-8.4+.6,3.2),(-7.3,3.35),(-2.6,3.35),(2.2,3.35),(7.2,3.35),(12,3.35),(16.4,3.45),(-12.5,-3.6),(-7.2,-3.75),(2.2,-3.75),(7.2,-3.75),(11.8,-3.75),(16.3,-3.7)]:
    cxp,cyp=int((zz+19)*px),int((xx0+5.25)*px);s=int(.14*px);q=slice(cyp-s,cyp+s),slice(cxp-s,cxp+s);img[q]=np.array((62,60,58))*(1+.05*grain[q][...,None]);cv2.rectangle(img,(cxp-s,cyp-s),(cxp+s,cyp+s),(40,42,44),2);edge[q]=0
hgt=np.clip(edge/4,0,1)*.6+grain*.05+tilt[lab]*.0
cv2.imwrite('tex/floor.png',np.clip(img,0,255).astype('u1'))
cv2.imwrite('work/floor_h.png',(np.clip(hgt+.2,0,1)*255).astype('u1'))
cv2.imwrite('work/floor_s.jpg',img[:1100,:1700])
# --- plaster (tile 4 m, 1024) rough sprayed render
def tile(n,scales,amps,seed):
    r=np.random.default_rng(seed);o=np.zeros((n,n),'f4')
    for s,a in zip(scales,amps):
        k=r.standard_normal((n,n));F=np.fft.fft2(k);fy=np.fft.fftfreq(n)[:,None];fx=np.fft.fftfreq(n)[None];f_=np.hypot(fx,fy);G=np.exp(-((f_*s-1)**2)/.18);q=np.real(np.fft.ifft2(F*G));o+=a*(q/q.std()).astype('f4')
    return o
p=tile(1024,[7,14,30,80,260],[.35,.6,.5,.3,.35],5);p/=p.std()
hp=np.clip(.5+p*.14,0,1);alb=np.array((196,208,214),'f4')*(1+.035*p[...,None]+.03*tile(1024,[200,450],[.6,.8],6)[...,None]);cv2.imwrite('tex/plaster.png',np.clip(alb,0,255).astype('u1'));cv2.imwrite('tex/plaster_h.png',(hp*255).astype('u1'))
