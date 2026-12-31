import numpy as np,cv2
d=np.load('work/fbx.npz');V=d['Vertices'].reshape(-1,3);I=d['PolygonVertexIndex'].copy();I[I<0]=~I[I<0];I=I.reshape(-1,3);UV=d['UV'].reshape(-1,2)[d['UVIndex']].reshape(-1,3,2)
# y-up: plan coords (z, x)
tri=V[I];n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);A=np.linalg.norm(n,axis=1)/2;n/=np.maximum(2*A[:,None],1e-12)
w=abs(n[:,1])<.15
th=np.arctan2(n[:,2],n[:,0]);best=max(np.arange(-45,45,.05),key=lambda a:(A[w]*(np.cos(2*2*(th[w]-np.radians(a)))**15)).sum())
print('angle',best)
a=np.radians(best);R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]])
Q=V.copy();Q[:,[0,2]]=V[:,[0,2]]@R.T
tri=Q[I];print(Q.min(0),Q.max(0))
n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-12);c=tri.mean(1)
def peaks(ax,mask):
    h,e=np.histogram(c[mask][:,ax],bins=np.arange(-22,22,.05),weights=A[mask]);ix=np.argsort(-h)[:16];print('xyz'[ax],sorted([(round(float(e[i]),2),round(float(h[i]),1)) for i in ix]))
peaks(0,abs(n[:,0])>.95);peaks(2,abs(n[:,2])>.95);peaks(1,abs(n[:,1])>.97)
np.savez('work/scan.npz',tri=tri.astype('f4'),uv=UV.astype('f4'),n=n.astype('f4'),A=A)
