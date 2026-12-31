import numpy as np,cv2,ctypes
L=ctypes.CDLL('work/rast.so')
T=cv2.imread('work/scan_texture.jpg')
D=np.load('work/scan.npz');tri=D['tri'];uv=D['uv'].reshape(-1,6).astype('f4').copy();n=D['n']
fp=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def ortho(name,ux,uy,uz,u0,u1,v0,v1,d0,d1,s=100,mask=None):
    """ux,uy,uz: 3-vectors right, up, depth(away from viewer)"""
    t=tri if mask is None else tri[mask];u=uv if mask is None else uv[mask]
    P=np.empty((len(t),3,3),'f4');P[...,0]=(t@np.array(ux,'f4')-u0)*s;P[...,1]=(v1-t@np.array(uy,'f4'))*s;P[...,2]=t@np.array(uz,'f4')
    W=int((u1-u0)*s);H=int((v1-v0)*s);out=np.zeros((H,W,3),'u1');zb=np.full((H,W),1e9,'f4')
    P=np.ascontiguousarray(P.reshape(-1,9));u=np.ascontiguousarray(u)
    L.rast(fp(P),fp(u),len(t),fp(T),T.shape[1],T.shape[0],fp(out),fp(zb),W,H,ctypes.c_float(d0),ctypes.c_float(d1),0)
    cv2.imwrite(f'work/o_{name}.png',out);np.save(f'work/o_{name}_z.npy',zb);print(name,out.shape,(zb<1e8).mean());return out,zb
if __name__=='__main__':
    cx=2.15
    ortho('xneg',[0,0,-1],[0,1,0],[-1,0,0],-19.2,19.9,-.2,7.2,-cx+.5,9.3)   # looking -x ; right=-z
    ortho('xpos',[0,0,1],[0,1,0],[1,0,0],-19.9,19.2,-.2,7.2,cx+.5,10.5)     # looking +x
    ortho('floor',[0,0,1],[-1,0,0],[0,-1,0],-19.9,19.2,-10.6,9.3,-.7,.2)
    ortho('zpos',[-1,0,0],[0,1,0],[0,0,1],-9,4,-.2,7.2,14,19.5)
    ortho('zneg',[1,0,0],[0,1,0],[0,0,-1],-4,9,-.2,7.2,15,20)
    for k in('xneg','xpos','floor'):
        i=cv2.imread(f'work/o_{k}.png');cv2.imwrite(f'work/s_{k}.jpg',cv2.resize(i,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
