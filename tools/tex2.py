import sys,pickle;sys.path.insert(0,'/home/claude/scripts')
from texwalls import *
M=pickle.load(open('work/mods.pkl','rb'))
def cell(key,kind):
    s,k=key[0],int(key[1]);D=L_ if s=='L' else R_;cz,h,ap=D[k];z0,z1=span(D,k);im,m=M[kind+key]
    u0=(-z1-.1) if s=='L' else z0-.1
    if kind=='F': a,b,top=((-z1,-z0) if s=='L' else (z0,z1))+(HF,)
    else:
        c=-cz if s=='L' else cz;a,b,top=c-h-.05,c+h+.05,ap+.06
    x0,x1=round((a-u0)*PPM),round((b-u0)*PPM);y0,y1=round((4.98-top)*PPM),round((4.98)*PPM)
    return np.nan_to_num(im[y0:y1,x0:x1]).astype('f4'),m[y0:y1,x0:x1]
def rect(sh,x0,y0,x1,y1):
    m=np.zeros(sh,bool);H,W=sh;m[int(y0*H):int(y1*H),int(x0*W):int(x1*W)]=True;return m
def poly(sh,pts):
    m=np.zeros(sh,'u1');H,W=sh;cv2.fillPoly(m,[np.int32([(x*W,y*H) for x,y in pts])],1);return m>0
I={k:cell(k,'I') for k in('L1','L2','L3','R1','R3','R4','R5')}
bad={'L1':[(.0,.0,0,0)],'L2':[(.42,.9,.55,1),(.93,.82,1,1)],'R1':[(.72,.62,.95,.8)],'R2':[(.33,.42,.8,1.)],'R3':[(.33,.5,.72,.82),(.15,.88,.28,1)],'R5':[(.7,.74,1,1)],'L3':[],'R4':[]}
def sub(k,x0,y0,x1,y1):
    im,m=I[k];return im,m&rect(m.shape,x0,y0,x1,y1)
I={k:(delight(v[0],v[1],TI,s=60,kl=.5,kc=.75),v[1]) for k,v in I.items()}
pool=[sub('L3',.06,.22,.9,.99),sub('R4',.06,.36,.94,.99),sub('L2',.42,.1,.95,.85)]
res={}
for k,(im,m) in I.items():
    sh=m.shape;b=np.zeros(sh,bool)
    for r in bad[k]: b|=rect(sh,*r)
    yy,xx=np.mgrid[:sh[0],:sh[1]];W=sh[1]/PPM;X=xx/PPM-W/2;r=W/2-.05;Y=sh[0]/PPM-.06-r-((yy)/PPM);Y=(sh[0]-yy)/PPM-( sh[0]/PPM-.06-r)
    inside=(np.abs(X)<r)&((Y<0)|(X**2+Y**2<r*r))
    hole=(b|~m)&inside
    # doors: exclude true opening from synth
    door={'L2':(.13,.40,.40,.93),'R1':(.30,.36,.71,.97),'R3':(.72,.38,1,.95),'R5':(.28,.33,.72,1)}.get(k)
    if door is not None: hole&=~rect(sh,*door)|b
    small=cv2.morphologyEx(hole.astype('u1'),cv2.MORPH_OPEN,np.ones((25,25),'u1'))>0
    big=cv2.dilate(small.astype('u1'),np.ones((15,15),'u1'))>0
    big&=inside
    if door is not None: big&=~rect(sh,*door)|b
    base=edgefill(im,m&~b)
    if big.any(): base=synth(base,big,pool,seed=hash(k)%97 if 0 else ord(k[1]))
    if big.any(): base=delight(base,inside,TI,s=60,kl=.35,kc=.7)
    res['I'+k]=np.clip(base,0,255).astype('u1')
for k in('L1','L2','L3','L4','R1','R2'):
    im,m=cell(k,'F');im=edgefill(im,m);res['F'+k]=np.clip(im,0,255).astype('u1')
pickle.dump(res,open('work/cells.pkl','wb'))
def sheet(ks,c,fn):
    h=max(res[k].shape[0] for k in ks);w=max(res[k].shape[1] for k in ks);S=np.zeros((h*((len(ks)+c-1)//c),w*c,3),'u1')
    for i,k in enumerate(ks):a=res[k];S[(i//c)*h:(i//c)*h+a.shape[0],(i%c)*w:(i%c)*w+a.shape[1]]=a
    cv2.imwrite(fn,cv2.resize(S,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
sheet([k for k in res if k[0]=='I'],4,'work/cI.jpg');sheet([k for k in res if k[0]=='F'],3,'work/cF.jpg')
