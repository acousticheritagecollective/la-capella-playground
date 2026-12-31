import numpy as np,json
L=[(14.65,18.09),(9.88,13.97),(4.95,9.04),(.17,4.17),(-4.80,-.57),(-9.4,-5.32),(-14.1,-10.05),(-18.4,-14.85)]
R=[(14.63,18.1),(9.86,13.96),(5.07,9.17),(.35,4.34),(-4.39,-.38),(-9.2,-5.1),(-14.0,-9.95),(-18.3,-14.7)]
for nm,B,s,u0 in(('xneg2',L,-1,-19.2),('xpos2',R,1,-19.9)):
    z=np.load(f'work/o_{nm}_z.npy');face=2.42 if s<0 else 6.7
    for k,(a,b) in enumerate(B):
        c=(a+b)/2;pts=[]
        for y in np.arange(2.8,4.75,.05):
            r=int((5.6-y)*200);ci=int((s*c-u0)*200);row=z[r];W=int((b-a)*110)
            def edge(d):
                run=0
                for i in range(20,W):
                    j=ci+d*i
                    if not 0<=j<len(row):return None
                    v=row[j]
                    if abs(v-face)<.16: run+=1
                    else: run=0
                    if run>8:return i-8
            l,rr=edge(-1),edge(1)
            if l and rr and l<W-10 and rr<W-10: pts.append((y,(u0+(ci-l)/200)*s,(u0+(ci+rr)/200)*s))
        if len(pts)<6: print(nm,k+1,'few');continue
        p=np.array(pts);X=np.r_[p[:,1],p[:,2]];Y=np.r_[p[:,0],p[:,0]]
        A=np.c_[2*X,2*Y,np.ones(len(X))];q=np.linalg.lstsq(A,X**2+Y**2,rcond=None)[0];r=np.sqrt(q[2]+q[0]**2+q[1]**2)
        res=np.abs(np.hypot(X-q[0],Y-q[1])-r).mean()
        print(nm,k+1,'cz %.2f cy %.2f r %.2f apex %.2f | half %.2f mid %.2f res %.3f'%(q[0],q[1],r,q[1]+r,(b-a)/2,c,res))
