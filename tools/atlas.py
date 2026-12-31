import pickle,cv2,numpy as np,json
C=pickle.load(open('work/cells.pkl','rb'));U={}
def pack(name,items,cols,pad=8):
    cw=max(a.shape[1] for _,a in items)+2*pad;ch=max(a.shape[0] for _,a in items)+2*pad;rows=(len(items)+cols-1)//cols
    W,H=cw*cols,ch*rows;S=np.zeros((H,W,3),'u1')
    for i,(k,a) in enumerate(items):
        b=cv2.copyMakeBorder(a,pad,ch-pad-a.shape[0],pad,cw-pad-a.shape[1],cv2.BORDER_REPLICATE);x,y=(i%cols)*cw,(i//cols)*ch;S[y:y+ch,x:x+cw]=b
        U[k]=dict(tex=name,x=(x+pad)/W,y=(y+pad)/H,w=a.shape[1]/W,h=a.shape[0]/H,wm=a.shape[1]/200,hm=a.shape[0]/200)
    print(name,S.shape);cv2.imwrite(f'tex/{name}.png',S)
pack('infill',[(k,C[k]) for k in C if k[0]=='I'],4)
pack('face',[(k,C[k]) for k in C if k[0]=='F'],3)
E=cv2.imread('tex/end.png');N=cv2.imread('tex/entr.png');D=cv2.imread('work/door.png')
D=np.clip(D.astype('f4')*np.array([1.25,1.15,.95])*.95,0,255).astype('u1')
H=2150+16;S=np.zeros((H,1820*2+32,3),'u1')
def put(k,a,x,y,h=None):
    b=cv2.copyMakeBorder(a,8,8,8,8,cv2.BORDER_REPLICATE);S[y:y+b.shape[0],x:x+b.shape[1]]=b
    U[k]=dict(tex='ends',x=(x+8)/S.shape[1],y=(y+8)/H,w=a.shape[1]/S.shape[1],h=a.shape[0]/H,wm=a.shape[1]/200,hm=a.shape[0]/200)
put('END',E,0,0);put('ENT',N,1836,0);put('DOOR',D,1836,1086)
# generic wood tile from the door lower panel, and tan ashlar for cornice/steps
r=np.random.default_rng(1);n=cv2.resize(r.standard_normal((6,90)).astype('f4'),(400,400),interpolation=cv2.INTER_CUBIC)+.5*cv2.resize(r.standard_normal((12,200)).astype('f4'),(400,400),interpolation=cv2.INTER_CUBIC)
wd=np.clip(np.array((38,52,82),'f4')*(1+.16*n[...,None]),0,255).astype('u1');wd[:,::100]=(wd[:,::100]*.45).astype('u1');put('WOOD',wd,1836+430,1086)
cv2.imwrite('tex/ends.png',S);json.dump(U,open('work/uv.json','w'));print(S.shape,D.shape)
