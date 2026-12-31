import sys;sys.path.insert(0,'/home/claude/scripts')
from ortho import *; from cfg import *
import os
S2=PPM*2
def render(side,k):
    D=L_ if side=='L' else R_
    z0,z1=span(D,k); 
    if side=='L': o,zb=ortho('tmp',[0,0,-1],[0,1,0],[-1,0,0],-z1-.1,-z0+.1,-.1,4.98,-1.65,3.9,S2)
    else: o,zb=ortho('tmp',[0,0,1],[0,1,0],[1,0,0],z0-.1,z1+.1,-.1,4.98,2.65,8.2,S2)
    return o,zb
import cfg;L_,R_=cfg.L,cfg.R
def half(o,m):
    """area-downsample with mask"""
    m3=m.astype('f4');a=cv2.resize(o.astype('f4')*m3[...,None],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA);w=cv2.resize(m3,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)
    return np.where(w[...,None]>.3,a/np.maximum(w,1e-3)[...,None],0),w>.6
def delight(im,m,target,s=100,kl=.88,kc=.8):
    m3=m.astype('f4');g=lambda a:cv2.GaussianBlur(a,(0,0),s)
    im=np.clip(im,1,255);w=g(m3)+1e-3
    b=np.dstack([g(im[...,c]*m3) for c in range(3)])/w[...,None]
    t=np.array(target[::-1],'f4');Lb=b.mean(2,keepdims=True);Lt=t.mean()
    out=im*(Lt/Lb)**kl*(Lt/ (Lt)) ; ch=(t/Lt)/(b/Lb); out=out*ch**kc
    # match global mean
    mu=out[m].mean(0);out*=(t/mu)
    return np.clip(out,0,255)
def edgefill(im,m,it=60):
    """extend valid pixels outward with nearest + slight blur"""
    inv=(~m).astype('u1');_,lab=cv2.distanceTransformWithLabels(inv,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    ys,xs=np.nonzero(m);lut=np.zeros(lab.max()+1,int);lut[lab[ys,xs]]=np.arange(len(ys));idx=lut[lab]
    return np.where(m[...,None],im,im[ys[idx],xs[idx]])
def synth(im,hole,pools,B=72,ov=24,seed=0,down=3,k=6):
    """patch-based fill of `hole` using clean pools (list of (img,validmask))"""
    rng=np.random.default_rng(seed);im=im.astype('f4').copy();known=~hole;H,W=hole.shape
    P=[]
    for p,m in pools:
        ok=cv2.erode(m.astype('u1'),np.ones((B+2*ov,)*2,'u1'),anchor=(0,0),borderValue=0)
        P.append((p.astype('f4'),cv2.resize(p.astype('f4'),None,fx=1/down,fy=1/down,interpolation=cv2.INTER_AREA),ok))
    T=B+2*ov;ys=range(-ov,H,B);xs=range(-ov,W,B)
    for y in ys:
        for x in xs:
            y0,y1=max(y,0),min(y+T,H);x0,x1=max(x,0),min(x+T,W)
            hc=hole[y0:y1,x0:x1]
            if not (hc&~known[y0:y1,x0:x1]).any(): continue
            kn=known[y0:y1,x0:x1];tp=im[y0:y1,x0:x1]
            hh,ww=(y1-y0)//down,(x1-x0)//down
            ts=cv2.resize(tp,(ww,hh),interpolation=cv2.INTER_AREA);ms=cv2.resize(kn.astype('f4'),(ww,hh),interpolation=cv2.INTER_AREA);ms=(ms>.9).astype('f4')
            best=[]
            for pi,(p,ps,ok) in enumerate(P):
                oks=ok[::down,::down][:ps.shape[0]-hh+1,:ps.shape[1]-ww+1].astype(bool)
                if ms.sum()>10: e=cv2.matchTemplate(ps,ts,cv2.TM_SQDIFF,mask=np.dstack([ms]*3))/ms.sum()
                else: e=rng.random((ps.shape[0]-hh+1,ps.shape[1]-ww+1)).astype('f4')
                e=e[:oks.shape[0],:oks.shape[1]].copy();e[~oks[:e.shape[0],:e.shape[1]]]=1e12;e[np.repeat(np.repeat(rng.random((e.shape[0]//6+1,e.shape[1]//6+1))<.6,6,0),6,1)[:e.shape[0],:e.shape[1]]]=1e12
                for i in np.argsort(e.ravel())[:k*8]: best.append((e.ravel()[i],pi,*np.unravel_index(i,e.shape)))
            best.sort(key=lambda t:t[0]);b=best[rng.integers(0,min(k,len(best)))]
            p=P[b[1]][0];sy,sx=min(b[2]*down,p.shape[0]-(y1-y0)),min(b[3]*down,p.shape[1]-(x1-x0));src=p[sy:sy+y1-y0,sx:sx+x1-x0]
            # min-cut via distance-weighted seam: use watershed-like cost path approx with graph of error -> dynamic prog on both axes
            alpha=np.ones(kn.shape,'f4');err=((src-tp)**2).sum(2)
            if kn.any():
                def seam(E): # vertical seam per row, returns col
                    c=E.copy()
                    for r in range(1,len(c)):
                        a=c[r-1];l=np.r_[1e18,a[:-1]];q=np.r_[a[1:],1e18];c[r]+=np.minimum(a,np.minimum(l,q))
                    out=np.zeros(len(c),int);out[-1]=c[-1].argmin()
                    for r in range(len(c)-2,-1,-1):
                        j=out[r+1];lo=max(j-1,0);out[r]=lo+c[r,lo:j+2].argmin()
                    return out
                if x0>0 and kn[:,:ov].mean()>.5:
                    s=seam(err[:,:ov]);alpha*=(np.arange(alpha.shape[1])[None]>=s[:,None])
                if y0>0 and kn[:ov].mean()>.5:
                    s=seam(err[:ov].T);alpha*=(np.arange(alpha.shape[0])[:,None]>=s[None])
                alpha=cv2.GaussianBlur(alpha,(0,0),1.5);alpha[~kn]=1
            orig=~hole[y0:y1,x0:x1]   # protect original outside hole with feather
            f=cv2.GaussianBlur((~orig).astype('f4'),(0,0),4);f=np.where(orig,f*(f>.05),1)
            alpha=alpha*f
            im[y0:y1,x0:x1]=src*alpha[...,None]+tp*(1-alpha[...,None]);known[y0:y1,x0:x1]=True
    return im
TF=(172,159,141);TI=(150,137,120)
if __name__=='__main__':
    out={}
    for key in('L1','L2','L3','L4','R1','R2','R3','R4','R5'):
        s,k=key[0],int(key[1]);o,zb=render(s,k);fz=2.42 if s=='L' else 6.7
        valid=(zb<1e8)&(o.sum(2)>25)
        mf=valid&(np.abs(zb-fz)<.2);mi=valid&(zb-fz>.5)&(zb-fz<.85)
        k5=np.ones((9,9),'u1');mf=cv2.erode(mf.astype('u1'),k5)>0;mi=cv2.erode(mi.astype('u1'),k5)>0
        F,Mf=half(o,mf);I,Mi=half(o,mi)
        F=delight(F,Mf,TF);out['F'+key]=(F,Mf)
        if key!='L4': I=delight(I,Mi,TI);out['I'+key]=(I,Mi)
    import pickle;pickle.dump(out,open('work/mods.pkl','wb'))
    for t in'FI':
        ks=[k for k in out if k[0]==t];h=max(out[k][0].shape[0] for k in ks);w=max(out[k][0].shape[1] for k in ks)
        S=np.zeros((h*2,w*5,3),'u1')
        for i,k in enumerate(ks):
            a=out[k][0]*out[k][1][...,None];y,x=(i//5)*h,(i%5)*w;S[y:y+a.shape[0],x:x+a.shape[1]]=a
        cv2.imwrite(f'work/m{t}.jpg',cv2.resize(S,None,fx=.45,fy=.45,interpolation=cv2.INTER_AREA))
