import pickle,numpy as np,ctypes,time
G=pickle.load(open('work/geo.pkl','rb'));B=ctypes.CDLL('work/bake.so');fp=lambda a:a.ctypes.data_as(ctypes.c_void_p)
A={'face':.33,'infill':.28,'floor':.17,'plaster':.72,'ends':.27,'metal':.03,'chapel':.75,'sky':0,'sky_win':0,'led':0}
tri=[];alb=[];own=[]
for m,d in G.items(): t=d['p'][d['i'].reshape(-1,3)];tri.append(t);alb.append(np.full(len(t),A[m],'f4'));own+=[(m,i) for i in range(len(t))]
T=np.ascontiguousarray(np.concatenate(tri).reshape(-1,9).astype('f4'));alb=np.concatenate(alb);B.init(fp(T),len(T))
t=T.reshape(-1,3,3);n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);ar=np.linalg.norm(n,axis=1)/2;n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12);c=t.mean(1)
# orientation check from interior probes
rng=np.random.default_rng(0);pr=[(x,y,z) for x in(-3.5,0,3.5) for y in(.4,1.7,4.,6.5) for z in np.linspace(-18,18,13)]+[(-7,y,z) for y in(.6,2,4.6) for z in(1.5,2.4,3.5,-1,-2.5,-4)]+[(-10.3,y,2.3) for y in (1,3,5)]+[(-10.3,y,-2.5) for y in(1,3,5.5)]+[(x,y,-20.2) for x in(-2.8,0,2.8) for y in(6,7.5)]+[(x,y,z) for z in bz for x in (0,3) for y in(5.7,6.2)] if 0 else [(x,y,z) for x in(-3.5,0,3.5) for y in(.4,1.7,4.,6.5) for z in np.linspace(-18,18,13)]+[(-7,y,z) for y in(.6,2,4.6) for z in(1.5,2.4,3.5,-1,-2.5,-4)]+[(-10.3,y,2.3) for y in (1,3,5)]+[(-10.3,y,-2.5) for y in(1,3,5.5)]+[(x,y,-20.2) for x in(-2.8,2.8) for y in(6,7.5)]+[(0,12-.8,14.75),(0,11,14.9)]
F=np.zeros(len(c),int);K=np.zeros(len(c),int)
for p in np.array(pr,'f4'):
    for sg,acc in((1,F),(-1,K)):
        o=(c+sg*n*.004).astype('f4').copy();side=((p-c)*n*sg).sum(1)>1e-3;o=np.ascontiguousarray(o);tg=np.ascontiguousarray(np.broadcast_to(p,o.shape).astype('f4'));r=np.zeros(len(o),'u1');B.vis(fp(o),fp(tg),len(o),fp(r));acc+=(r>0)&side
from collections import Counter
pid=np.concatenate([d['k'] for d in G.values()]);kk=np.bincount(pid,K*ar);ff=np.bincount(pid,F*ar);flip=(kk>ff)[pid];amb=np.minimum(kk,ff)/np.maximum(kk+ff,1e-9);print('patches',len(np.unique(pid)),'ambiguous',[(int(i),round(float(kk[i]),1),round(float(ff[i]),1)) for i in np.nonzero(amb>.05)[0]][:20]);print('only back visible',Counter(own[i][0] for i in np.nonzero(flip)[0]));print('both',Counter(own[i][0] for i in np.nonzero((K>0)&(F>0))[0]));print('never seen',Counter(own[i][0] for i in np.nonzero((K==0)&(F==0))[0]))
for m in set(own[i][0] for i in np.nonzero(flip)[0]):
    q=c[[i for i in np.nonzero(flip)[0] if own[i][0]==m]];print(m,q.min(0).round(1),q.max(0).round(1))
# fix: flip winding + vertex normals of those triangles (patches have own vertices)
k=0
for m,d in G.items():
    I=d['i'].reshape(-1,3);f=flip[k:k+len(I)];k+=len(I)
    if f.any():
        v=np.unique(I[f]);I[f]=I[f][:,[0,2,1]];d['n'][v]*=-1;d['i']=I.ravel()
import sys
if len(sys.argv)>1:
    T=np.ascontiguousarray(np.concatenate([d['p'][d['i'].reshape(-1,3)] for d in G.values()]).reshape(-1,9).astype('f4'));t=T.reshape(-1,3,3);n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);n=(n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)).astype('f4');n=np.ascontiguousarray(n)
    E=[]
    def em(ch,o,u,v,nn,w):
        u,v=np.array(u,float),np.array(v,float);area=np.linalg.norm(np.cross(u,v));nn=np.array(nn,float);nn/=np.linalg.norm(nn);E.append([ch,*o,*u,*v,*nn,w*area])
    for z in np.linspace(-18.9,18.9,5)[:-1]:
        for sx in(-1,1): em(0,(sx*4.37,5.47,z),(0,0,9.45),(sx*.10,0,0),(-sx*.45,1,0),16)
    for z in np.linspace(-18.9,18.9,9)[:-1]:
        for sx in(-1,1): em(0,(sx*4.28,5.02,z),(0,0,4.725),(sx*-.12,0,0),(-sx*.55,-1,0),13)
    em(0,(-8.6,4.3,.6),(2.6,0,0),(0,0,3.2),(0,1,0),1.1);em(0,(-10.4,4.3,-4.3),(4.4,0,0),(0,0,3.4),(0,1,0),.9);em(0,(-10.9,4.2,1.6),(1.2,0,0),(0,0,1.4),(0,1,0),.6)
    em(1,(-.6,11.2,14.15),(1.2,0,0),(0,0,1.2),(0,-1,0),9);em(1,(-.3,7.9,19.45),(.6,0,0),(0,1.3,0),(0,0,-1),2.2)
    E=np.array(E,'f4')
    t0=time.time();spp=int(sys.argv[1])
    for m,d in G.items():
        o=np.zeros((len(d['p']),3),'f4');p=np.ascontiguousarray(d['p']);nn=np.ascontiguousarray(d['n'].astype('f4'))
        B.bake(fp(p),fp(nn),len(p),fp(n),fp(alb),fp(E),len(E),2,spp,4,fp(o));
        # weld + smooth the Monte Carlo noise along the surface
        key=np.round(np.c_[p*200,nn*3]).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();N=inv.max()+1;cnt=np.bincount(inv,minlength=N);w=np.stack([np.bincount(inv,o[:,c],N)/cnt for c in range(3)],1)
        I=inv[d['i'].reshape(-1,3)];e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);dg=np.bincount(e[:,0],minlength=N)
        for _ in range(3): w=.45*w+.55*np.stack([np.bincount(e[:,0],w[e[:,1],c],N)/np.maximum(dg,1) for c in range(3)],1)*(dg>0)[:,None]+.55*w*(dg==0)[:,None]
        o=w[inv].astype('f4');d['b']=o;print(m,o.mean(0).round(3),o.max(0).round(2),'%.0fs'%(time.time()-t0),flush=True)
    pickle.dump(G,open('work/baked.pkl','wb'))
