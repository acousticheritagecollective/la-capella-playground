import sys,pickle;sys.path.insert(0,'/home/claude/scripts')
from texwalls import *
C=pickle.load(open('work/cells.pkl','rb'))
def get(name,ux,uz,u0,u1,v1,d0,d1,depth,tol):
    o,zb=ortho('tmp',ux,[0,1,0],uz,u0,u1,0,v1,d0,d1,400)
    m=(zb<1e8)&(o.sum(2)>25)&(np.abs(zb-depth)<tol);m=cv2.erode(m.astype('u1'),np.ones((13,13),'u1'))>0
    return half(o,m)
H=10.75
# end wall +z : right=-x  ; wall x -2.4..6.7 => u -6.7..2.4
im,m=get('zp',[-1,0,0],[0,0,1],-6.7,2.4,H,16,19.5,18.73,.25)
im=np.nan_to_num(delight(im,m,TI,s=110));h,w=m.shape;P=PPM
def R(x0,y0,x1,y1): # metres, y up from floor
    r=np.zeros((h,w),bool);r[max(0,int((H-y1)*P)):int((H-y0)*P),int(max(x0,0)*P):int(x1*P)]=True;return r
print(m.shape)
cv2.imwrite('work/zp0.jpg',cv2.resize(np.uint8(im*m[...,None]),None,fx=.4,fy=.4))
keep=R(4.6,2.8,7.6,6.1)
bad=~keep
good=m&~bad
hole=~good;hole=cv2.morphologyEx(hole.astype('u1'),cv2.MORPH_OPEN,np.ones((17,17),'u1'))>0;hole=cv2.dilate(hole.astype('u1'),np.ones((9,9),'u1'))>0
im=edgefill(im,good)
def cm(k,x0,y0,x1,y1):
    a=C[k].astype('f4');q=np.zeros(a.shape[:2],bool);q[int(y0*a.shape[0]):int(y1*a.shape[0]),int(x0*a.shape[1]):int(x1*a.shape[1])]=True;return a,q
L3p=cm('IL3',.08,.3,.88,.98);L3p[1][int(.72*L3p[1].shape[0]):int(.79*L3p[1].shape[0]),int(.52*L3p[1].shape[1]):int(.65*L3p[1].shape[1])]=False
pool=[L3p,cm('IR4',.06,.4,.94,.98)]
out=synth(im,hole,pool,B=110,ov=36,seed=5);out=delight(out,np.ones_like(hole),TI,s=70,kl=.45,kc=.75)
END=np.clip(out,0,255).astype('u1');cv2.imwrite('tex/end.png',END)
# entrance wall -z : right=+x, u -2.4..6.7, only to 5.3 m
H=5.35
im,m=get('zn',[1,0,0],[0,0,-1],-2.4,6.7,H,18,20,19.2,.22)
h,w=m.shape;print(m.shape)
cv2.imwrite('work/zn0.jpg',cv2.resize(np.uint8(np.nan_to_num(im)*m[...,None]),None,fx=.5,fy=.5))
dr=R(3.15,0,5.75,3.75) # door+frame keep
bad=R(0,0,3.3,H)|R(0,4.6,9.1,H)|R(5.75,0,9.1,2.0)|R(8.3,0,9.1,H)
im=np.nan_to_num(delight(im,m,TI,s=90,kc=.95));good=m&~bad
hole=~good&~dr;hole=cv2.morphologyEx(hole.astype('u1'),cv2.MORPH_OPEN,np.ones((17,17),'u1'))>0;hole=cv2.dilate(hole.astype('u1'),np.ones((9,9),'u1'))>0
im=edgefill(im,m&~(bad&~dr))
out=synth(im,hole,[L3p,cm('IR4',.06,.36,.94,.99)],B=110,ov=36,seed=9)
out=delight(out,~R(3.3,0,5.5,3.4),TI,s=70,kl=.45,kc=.75);cv2.imwrite('tex/entr.png',np.clip(out,0,255).astype('u1'))
o,zb=ortho('tmp',[1,0,0],[0,1,0],[0,0,-1],.95,3.0,0,3.4,18.5,21,400);cv2.imwrite('work/door.png',cv2.resize(o,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
S=np.zeros((max(END.shape[0],1),END.shape[1]+1900,3),'u1');S[:END.shape[0],:END.shape[1]]=END;S[:1070,END.shape[1]+20:END.shape[1]+20+w]=cv2.imread('tex/entr.png');d=cv2.imread('work/door.png');S[1100:1100+d.shape[0],END.shape[1]+20:END.shape[1]+20+d.shape[1]]=d
cv2.imwrite('work/ends.jpg',cv2.resize(S,None,fx=.45,fy=.45,interpolation=cv2.INTER_AREA))
