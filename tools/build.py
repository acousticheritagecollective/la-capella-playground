import sys,json,numpy as np;sys.path.insert(0,'/home/claude/scripts')
from cfg import *
from math import *
U=json.load(open('work/uv.json'));pi=np.pi
PID=0
M={}   # mat -> lists
def add(mat,P,N,UVs,I):
    d=M.setdefault(mat,dict(p=[],n=[],u=[],i=[],c=0,k=[]));d['p'].append(P);d['n'].append(N);d['u'].append(UVs);d['i'].append(I+d['c']);global PID;PID+=1;d['k'].append(np.full(len(I)//3,PID));d['c']+=len(P)
def grid(mat,f,uv,nu,nv,flip=False,us=None,vs=None,nrm=None):
    us=np.linspace(0,1,nu+1) if us is None else us;vs=np.linspace(0,1,nv+1) if vs is None else vs
    P=np.array([[f(a,b) for b in vs] for a in us],float);T=np.array([[uv(a,b) for b in vs] for a in us],float)
    nu,nv=len(us)-1,len(vs)-1
    du=np.gradient(P,axis=0);dv=np.gradient(P,axis=1);N=np.cross(du,dv);L=np.linalg.norm(N,axis=2,keepdims=True);N=N/np.maximum(L,1e-9)
    if flip:N=-N
    if nrm is not None:N=np.broadcast_to(np.array(nrm,float),N.shape).copy()
    a=np.arange(nu)[:,None]*(nv+1)+np.arange(nv)[None];a=a.ravel();b=a+nv+1
    I=np.stack([a,b,b+1,a,b+1,a+1],1) if not flip else np.stack([a,b+1,b,a,a+1,b+1],1)
    add(mat,P.reshape(-1,3),N.reshape(-1,3),T.reshape(-1,2),I.reshape(-1))
def quad(mat,A,B,D,uvr=None,res=.35,flip=False,rep=1.):
    """parallelogram A, A+u, A+v ; normal u x v ; uvr=(cell,x0,x1,y0,y1) metres in cell or None -> metric uv /rep"""
    A,B,D=map(lambda q:np.array(q,float),(A,B,D));u,v=B-A,D-A;lu,lv=np.linalg.norm(u),np.linalg.norm(v)
    if mat=='floor': g=lambda a,b:(a*lu/38+A[0]*.11,b*lv/10.5+A[2]*.07)
    elif uvr is None: g=lambda a,b:(a*lu/rep,b*lv/rep)
    else: g=lambda a,b:cuv(uvr[0],uvr[1]+(uvr[2]-uvr[1])*a,uvr[3]+(uvr[4]-uvr[3])*b)
    grid(mat,lambda a,b:A+u*a+v*b,g,max(1,ceil(lu/res)),max(1,ceil(lv/res)),flip)
def box(mat,c0,c1,res=1.,rep=1.,uvr=None,skip=''):
    x0,y0,z0=c0;x1,y1,z1=c1
    F={'+x':((x1,y0,z1),(x1,y0,z0),(x1,y1,z1)),'-x':((x0,y0,z0),(x0,y0,z1),(x0,y1,z0)),'+y':((x0,y1,z1),(x1,y1,z1),(x0,y1,z0)),'-y':((x0,y0,z0),(x1,y0,z0),(x0,y0,z1)),'+z':((x0,y0,z1),(x1,y0,z1),(x0,y1,z1)),'-z':((x1,y0,z0),(x0,y0,z0),(x1,y1,z0))}
    for k,(a,b,d) in F.items():
        if k not in skip.split(','):
            if uvr: 
                w=min(np.linalg.norm(np.subtract(b,a)),uvr[2]-uvr[1]);h=min(np.linalg.norm(np.subtract(d,a)),uvr[4]-uvr[3]);quad(mat,a,b,d,(uvr[0],uvr[1],uvr[1]+w,uvr[3],uvr[3]+h),res)
            else: quad(mat,a,b,d,None,res,rep=rep)
def cuv(cell,x,y):
    """x metres from cell's left edge, y metres above cell's bottom -> glTF uv (v down)"""
    c=U[cell];e=.004;x=min(max(x,e),c['wm']-e);y=min(max(y,e),c['hm']-e)
    return (c['x']+x/c['wm']*c['w'],c['y']+(1-y/c['hm'])*c['h'])
HX=4.55;DX=5.2;dz=-CZ
TX={'face':'face','infill':'infill','ends':'ends'}
SRC={'L':{1:('L1',0),2:('L2',0),3:('L3',0),4:('L4',0),5:('L4',1),6:('L3',1),7:('L2',1),8:('L1',1)},
     'R':{1:('R1',0),2:('R2',0),3:('L3',0),4:('L4',0),5:('L2',0),6:('R2',1),7:('L3',1),8:('R1',1)}}
INF={'L':{1:('L1',0),2:('L2',0),3:('L3',0),6:('R4',0),7:('L3',1),8:('L1',1)},
     'R':{1:('R1',0),2:('R4',1),3:('R3',0),4:('R4',0),5:('R5',0),6:('L3',0),7:('R4',1),8:('L1',0)}}
DOORS={('L',2):(12.39,13.42,.58,2.50,.17,.62,'niche'),('R',1):(15.80,16.97,.42,2.64,.17,.28,'door'),('R',3):(8.06,9.15,.50,2.56,.14,.9,'niche'),('R',5):(-3.17,-1.68,0,2.84,0.,.32,'door')}
for side,D in(('L',L),('R',R)):
    sx=-1 if side=='L' else 1
    for k,(cz,r,ap) in D.items():
        cy=ap-r;z0,z1=span(D,k);sk,mir=SRC[side][k];SD=L if sk[0]=='L' else R;c2,r2,ap2=SD[int(sk[1])];cy2=ap2-r2;a0,a1=span(SD,int(sk[1]))
        # s = signed screen-right offset from bay centre when facing wall.  L: right=-z ; R: right=+z
        sr=-1 if side=='L' else 1;s2=-1 if sk[0]=='L' else 1
        wl,wr=(z1-cz,cz-z0) if side=='L' else (cz-z0,z1-cz)      # extents left/right (screen)
        Wl,Wr=(a1-c2,c2-a0) if sk[0]=='L' else (c2-a0,a1-c2)
        if mir: Wl_,Wr_=Wr,Wl
        else: Wl_,Wr_=Wl,Wr
        W=U['F'+sk]['wm']
        def sx2(s):  # target screen offset -> source cell x metres
            if s<-r: q=-r2-(-s-r)/(max(wl-r,1e-6))*(Wl_-r2)
            elif s>r: q=r2+(s-r)/(max(wr-r,1e-6))*(Wr_-r2)
            else: q=s/r*r2
            if mir:q=-q
            return q+Wl
        fc='F'+sk;pos=lambda s,y,d=0.:(sx*(HX+d),y,cz+sr*s+dz)
        # order so normal points into nave: u=screen right, v=up => normal = right x up toward viewer (both sides)
        for sa,sb in((-wl,-r),(r,wr)):
            ymap=lambda y:y/cy*cy2 if y<cy else cy2+(y-cy)*(HF-cy2)/(HF-cy)
            grid('face',lambda a,b:pos(sa+(sb-sa)*a,HF*b),lambda a,b:cuv(fc,sx2(sa+(sb-sa)*a),ymap(HF*b)),2,14)
        nth=28
        def fa(a,b):
            t=pi*(1-a);y=cy+r*sin(t);return pos(r*cos(t),y+(HF-y)*b)
        def ua(a,b):
            t=pi*(1-a);y=cy2+r2*sin(t);return cuv(fc,sx2(r*cos(t)),y+(HF-y)*b)
        grid('face',fa,ua,nth,4)
        # jambs + intrados
        pl,pr=min(wl-r,.34),min(wr-r,.34)
        def dep(sgn,d): # source x for reveal
            avail=(Wl_ if sgn<0 else Wr_)-r2-.02;q=sgn*(r2+.015+d*max(.05,min(avail,.36)));return (-q if mir else q)+Wl
        y0=0
        grid('face',lambda a,b:pos(-r,cy*b,(DX-HX)*(1-a)),lambda a,b:cuv(fc,dep(-1,1-a),cy2*b),2,9)      # left jamb, normal → right
        grid('face',lambda a,b:pos(r,cy*b,(DX-HX)*a),lambda a,b:cuv(fc,dep(1,a),cy2*b),2,9)
        def fi(a,b):
            t=pi*(1-a);return pos(r*cos(t),cy+r*sin(t),(DX-HX)*b)
        def ui(a,b):
            t=pi*(1-a);q=r2+.015+b*.30;x=q*cos(t);return cuv(fc,(-x if mir else x)+Wl,cy2+q*sin(t))
        grid('face',fi,ui,nth,2,flip=False)
        # infill
        if k in INF[side]:
            ik,im=INF[side][k];ID=L if ik[0]=='L' else R;c3,r3,ap3=ID[int(ik[1])];cell='I'+ik
            def iu(s,y): q=s/r*r3; return cuv(cell,(-q if im else q)+r3+.05,y/ap*ap3)
            rr=r+.025;top=lambda s:cy+sqrt(max(rr*rr-s*s,0))
            def strip(s0,s1,yb,yt,n,m):
                ss=s0+(s1-s0)*np.linspace(0,1,n+1)
                grid('infill',lambda a,b:pos(s0+(s1-s0)*a,yb(s0+(s1-s0)*a)+(yt(s0+(s1-s0)*a)-yb(s0+(s1-s0)*a))*b,DX-HX),lambda a,b:iu(s0+(s1-s0)*a,yb(s0+(s1-s0)*a)+(yt(s0+(s1-s0)*a)-yb(s0+(s1-s0)*a))*b),n,m)
            # cosine-spaced for arch ends
            def arcstrip(s0,s1,n):
                s0=-rr if s0<=-r+1e-6 else s0;s1=rr if s1>=r-1e-6 else s1;th=np.linspace(acos(max(-1,min(1,s0/rr))),acos(max(-1,min(1,s1/rr))),n+1)
                grid('infill',lambda a,b:pos(rr*cos(a),b*top(rr*cos(a)),DX-HX),lambda a,b:iu(rr*cos(a),b*top(rr*cos(a))),0,0,us=th,vs=np.linspace(0,1,14))
            dd=DOORS.get((side,k))
            if not dd: arcstrip(-r,r,24)
            else:
                d0,d1,sill,spr,rise,depth,kind=dd;dz0=(d0-cz)*sr;dz1=(d1-cz)*sr;e0,e1=min(dz0,dz1),max(dz0,dz1);e1=min(e1,r-.01)
                mid=(e0+e1)/2;hw=(e1-e0)/2;dt=lambda s:spr+rise*(1-((s-mid)/hw)**2)
                arcstrip(-r,e0,12)
                if e1<r-.02: arcstrip(e1,r,8)
                strip(e0,e1,dt,top,8,6)
                if sill>0: strip(e0,e1,lambda s:0,lambda s:sill,4,2)
                q=DX-HX;fr=.2
                S=lambda x:x/r*r3+r3+.05
                # reveals use the stone frame around the opening
                grid('infill',lambda a,b:pos(e0,sill+(dt(e0)-sill)*b,q+depth*(1-a)),lambda a,b:cuv(cell,S(e0)-.015-fr*(1-a)*.9,(sill+(dt(e0)-sill)*b)/ap*ap3),2,6)
                grid('infill',lambda a,b:pos(e1,sill+(dt(e0)-sill)*b,q+depth*a),lambda a,b:cuv(cell,(S(e1)+.015+fr*a*.9) if e1<r-.1 else S(e0)-.015-fr*a*.9,(sill+(dt(e0)-sill)*b)/ap*ap3),2,6)
                grid('infill',lambda a,b:pos(e0+(e1-e0)*a,dt(e0+(e1-e0)*a),q+depth*b),lambda a,b:cuv(cell,S(e0+(e1-e0)*a),dt(e0+(e1-e0)*a)/ap*ap3+.02+b*fr),8,2)
                grid('floor',lambda a,b:pos(e0+(e1-e0)*a,sill,q+depth*(1-b)),lambda a,b:((a*.9+2+k)/38,(b*.6+6)/10.5),2,2,flip=True)
                bm='plaster' if kind=='niche' else 'ends'
                w,h=e1-e0,spr+rise-sill
                def bu(a,b):
                    if kind=='niche': return (a*w/4,b*h/4)
                    return cuv('DOOR',.12+a*1.83,b*3.2)
                grid(bm,lambda a,b:pos(e0+w*a,sill+(dt(e0+w*a)-sill)*b,q+depth),bu,6,5)
                if sill>0: # two steps
                    for i,(h_,out) in enumerate(((sill*.5,.34),(sill*.98,.06))):
                        za,zb=sorted((pos(e0-(.16 if i==0 else .0),0)[2],pos(min(e1+(.16 if i==0 else 0),r-.005),0)[2]));xa,xb=sorted((sx*(DX-out),sx*(DX+.02)))
                        box('floor',(xa,0,za),(xb,h_,zb),.5,rep=10.5,skip='-y')
# floor
fu=lambda x,z:((z+19)/38,(x+5.25)/10.5)
grid('floor',lambda a,b:(-DX+2*DX*a,0,18.965-37.93*b),lambda a,b:fu(-DX+2*DX*a,18.965-37.93*b),34,120)
# end wall (+z): viewer looks +z, right=-x
EH=5.25;EA=HX;EB=5.45;vy=lambda x:EH+EB*sqrt(max(0,1-(x/EA)**2))
def endcol(x0,x1,yb,yt,n,m):  # x from x0 (screen left, +) to x1
    f=lambda a:x0+(x1-x0)*a
    grid('ends',lambda a,b:(f(a),yb(f(a))+(yt(f(a))-yb(f(a)))*b,18.965),lambda a,b:cuv('END',HX-f(a),yb(f(a))+(yt(f(a))-yb(f(a)))*b),n,m)
ww=.36;wt=lambda x:9.05+.36*sqrt(max(0,1-(x/ww)**2));wb=7.75
th=np.linspace(0,acos(ww/HX),11)
for sg in(1,-1):
    xs=[HX*cos(t) for t in th] if sg>0 else [-HX*cos(t) for t in th[::-1]]
    xs=np.array(xs);grid('ends',lambda a,b:(a,b*vy(a),18.965),lambda a,b:cuv('END',HX-a,b*vy(a)),0,0,us=xs,vs=np.linspace(0,1,30))
endcol(ww,-ww,lambda x:0,lambda x:wb,3,22);endcol(ww,-ww,wt,vy,10,4)
wd=.55;W0=18.965
grid('ends',lambda a,b:(ww*(1-.15*(1-a)),wb+(9.05-wb)*b,W0+wd*(1-a)),lambda a,b:cuv('END',3+a*.5,3+b*1.2),2,4)
grid('ends',lambda a,b:(-ww*(1-.15*a),wb+(9.05-wb)*b,W0+wd*a),lambda a,b:cuv('END',5+a*.5,3+b*1.2),2,4)
grid('ends',lambda a,b:(ww*cos(pi*a)*(1-.15*b),9.05+ww*sin(pi*a)*(1-.15*b),W0+wd*b),lambda a,b:cuv('END',3+a*1.1,5+b*.5),10,2)
grid('ends',lambda a,b:(ww-2*ww*a,wb,W0+wd*(1-b)),lambda a,b:cuv('END',3+a*.7,5+b*.5),1,2,flip=True)
grid('sky_win',lambda a,b:((ww-2*ww*a)*.85,wb+(wt((ww-2*ww*a)*.999)-wb)*b,W0+wd),lambda a,b:(a,b),8,2)
# vault with oculus
OZ,OR=14.75,.78;V=lambda ph,z:(EA*cos(ph),EH+EB*sin(ph),z)
def vu(ph,z): return (z/4,ph*5.05/4*1.0)
phw=.22  # half angle of patch
zs=[-18.965,OZ-1.2,OZ+1.2,18.965]
def vpart(p0,p1,za,zb,n,m): grid('plaster',lambda a,b:V(p0+(p1-p0)*a,za+(zb-za)*b),lambda a,b:vu(p0+(p1-p0)*a,za+(zb-za)*b),n,m)
def vn():pass
for za,zb in((zs[0],zs[1]),(zs[2],zs[3])): vpart(0,pi,za,zb,36,ceil((zb-za)/.35))
vpart(0,pi/2-phw*1.15,zs[1],zs[2],16,7);vpart(pi/2+phw*1.15,pi,zs[1],zs[2],16,7)
hx=EA*sin(phw*1.15)
def ring(a,b):
    t=2*pi*a;cx,cz_=cos(t),sin(t);m=1/max(abs(cx)/hx,abs(cz_)/1.2);q=OR+(m-OR)*b;x=q*cx;return V(acos(np.clip(x/EA,-1,1)),OZ+q*cz_)
grid('plaster',ring,lambda a,b:vu(acos(ring(a,b)[0]/EA),ring(a,b)[2]),48,4,flip=True)
grid('plaster',lambda a,b:(OR*cos(2*pi*a),vy(OR*cos(2*pi*a))+(11.35-vy(OR*cos(2*pi*a)))*b,OZ+OR*sin(2*pi*a)),lambda a,b:(a,b*.2),32,2,flip=False)
grid('sky',lambda a,b:(OR*b*cos(2*pi*a),11.35,OZ+OR*b*sin(2*pi*a)),lambda a,b:(a,b),32,2,flip=False)
box('metal',(-.8,10.78,OZ-.03),(.8,10.86,OZ+.03));box('metal',(-.03,10.78,OZ-.8),(.03,10.86,OZ+.8))
# cornice + lighting trough + led
for sx in(-1,1):
    for q in range(32):
        za,zb=-18.965+q*37.93/32,-18.965+(q+1)*37.93/32;xi=sx*(HX-.10);u=('FL3',.25+.9*(q%3),1.35+.9*(q%3),4.60,4.78)
        A_,B_=((xi,HF-.005,za),(xi,HF-.005,zb)) if sx>0 else ((xi,HF-.005,zb),(xi,HF-.005,za))
        quad('face',A_,B_,(A_[0],HF+.2,A_[2]),u,.6)
        C_=((sx*HX,HF-.005,A_[2]),(sx*HX,HF-.005,B_[2]));quad('face',C_[0],C_[1],A_,(u[0],u[1],u[2],4.5,4.6),.6)
    xa,xb=sorted((sx*(HX),sx*(HX-.24)));box('metal',(xa,HF+.2,-18.965),(xb,HF+.50,18.965),.6,skip='+x' if sx>0 else '-x')
    xa,xb=sorted((sx*(HX-.05),sx*(HX-.18)));q=HF+.505
    quad('led',(xa,q,18.96),(xb,q,18.96),(xa,q,-18.96),res=1.2)
# beams
def tube(mat,a,b,r=.012,n=5):
    a,b=np.array(a,float),np.array(b,float);d=b-a;L_=np.linalg.norm(d);d/=L_;u=np.cross(d,(0,0,1) if abs(d[2])<.9 else (1,0,0));u/=np.linalg.norm(u);v=np.cross(d,u)
    grid(mat,lambda s,t:a+(b-a)*t+r*(u*cos(2*pi*s)+v*sin(2*pi*s)),lambda s,t:(s,t),n,1)
bz=[(L[k][0]+R[k][0])/2+dz for k in range(1,9)]
for z in bz:
    box('metal',(-4.32,5.28,z-.04),(4.32,5.40,z+.04),1.)
    cy_=lambda x:5.52+.86*(abs(x)/4.12)**1.6
    X=np.linspace(-4.12,4.12,13)
    for a,b in zip(X[:-1],X[1:]): tube('metal',(a,cy_(a),z),(b,cy_(b),z),.011,4)
    for x in(-3.0,-1.5,1.5,3.0): tube('metal',(x,5.4,z),(x,cy_(x),z),.007,4)
    for x in(-2.6,2.6): box('metal',(x-.16,5.2,z-.07),(x+.16,5.28,z+.07))
# chapels
def chapel(D,k,za,zb,xb,deep,apex):
    cz,r,ap=D[k];cy=ap-r;c=cz+dz;za+=dz;zb+=dz;F=.30;w=(zb-za)/2;m=(za+zb)/2;sp=4.35;top=lambda z:sp+(apex-sp)*sqrt(max(0,1-((z-m)/w)**2))
    # steps inside the reveal
    for x0,h in((-4.72,.15),(-4.98,.30)): box('floor',(-5.2 if h<.3 else -5.35,0,c-r),(x0,h,c+r),.6,rep=10.5,skip='-x,-y')
    quad('floor',(-5.2,F,zb),(-5.2,F,za),(xb,F,zb),None,.4,rep=10.5)
    # side walls (normals facing inside)
    quad('chapel',(-DX,F,zb),(xb,F,zb),(-DX,sp,zb),None,.35,rep=4,flip=False);quad('chapel',(xb,F,za),(-DX,F,za),(xb,sp,za),None,.35,rep=4)
    grid('chapel',lambda a,b:(-DX+(xb+DX)*b,sp+(apex-sp)*sin(pi*a),m+w*cos(pi*a)),lambda a,b:(b*(xb+DX)/4,a*5/4),18,14,flip=True)
    # inner face of front wall
    ths=np.linspace(0,1,25)
    def fr(a,b):
        t=pi*a;z=c+r*cos(t);y=cy+r*sin(t);z2=min(max(z,za),zb);return (-DX-.001,y+(max(top(z2),y)-y)*b,z2)
    grid('chapel',fr,lambda a,b:(fr(a,b)[2]/4,fr(a,b)[1]/4),24,4,flip=False)
    for s0,s1 in((za,c-r),(c+r,zb)):
        if s1-s0>.01: grid('chapel',lambda a,b:(-DX-.001,F+(top(s0+(s1-s0)*a)-F)*b,s0+(s1-s0)*a),lambda a,b:(a*.1,b),1,12,flip=True)
    def wall(x,hole):
        if not hole: grid('chapel',lambda a,b:(x,F+(top(m-w*cos(pi*a))-F)*b,m-w*cos(pi*a)),lambda a,b:((m-w*cos(pi*a))/4,(top(m-w*cos(pi*a))-F)*b/4),18,16,flip=False)
        else:
            hc,hr,hs,xe=hole;ht=lambda z:hs+sqrt(max(0,hr*hr-(z-hc)**2))
            for s0,s1 in((za,hc-hr),(hc+hr,zb)): grid('chapel',lambda a,b:(x,F+(top(s0+(s1-s0)*a)-F)*b,s0+(s1-s0)*a),lambda a,b:((s1-s0)*a/4,b*1.2),3,14)
            grid('chapel',lambda a,b:(x,ht(hc-hr*cos(pi*a))+(top(hc-hr*cos(pi*a))-ht(hc-hr*cos(pi*a)))*b,hc-hr*cos(pi*a)),lambda a,b:(a*.7,b*.2),16,3)
            # stone quoins ring
            for sg in(-1,1): grid('face',lambda a,b:(x+.012,F+(hs-F)*b,hc+sg*(hr+.34*a)),lambda a,b:cuv('FL2',.05+.3*a,b*2.55),1,10,flip=sg<0)
            grid('face',lambda a,b:(x+.012,hs+(hr+.34*b)*sin(pi*a),hc-(hr+.34*b)*cos(pi*a)),lambda a,b:cuv('FL2',U['FL2']['wm']/2+(2.07+.3*b)*cos(pi*(1-a)),2.61+(2.07+.3*b)*sin(pi*(1-a))),16,1)
            quad('floor',(x,F+.12,hc+hr),(x,F+.12,hc-hr),(xe,F+.12,hc+hr),None,.4,rep=10.5);quad('floor',(x,F,hc-hr),(x,F,hc+hr),(x,F+.12,hc-hr),None,.5,rep=10.5,flip=True)
            x+=.013;quad('chapel',(x,F,hc+hr),(xe,F,hc+hr),(x,hs,hc+hr),None,.35,rep=4);quad('chapel',(xe,F,hc-hr),(x,F,hc-hr),(xe,hs,hc-hr),None,.35,rep=4)
            grid('chapel',lambda a,b:(x+(xe-x)*b,hs+hr*sin(pi*a),hc+hr*cos(pi*a)),lambda a,b:(b*.5,a),14,6,flip=True)
            grid('chapel',lambda a,b:(xe,F+(ht(hc-hr*cos(pi*a))-F)*b,hc-hr*cos(pi*a)),lambda a,b:(a*.7,b*1.2),14,14)
    wall(xb,deep)
chapel(L,4,.10,4.28,-9.05,(2.03+dz,1.34,4.1,-11.25),6.27)
chapel(L,5,-4.70,-.30,-11.1,None,6.35)
# entrance wall: viewer looks -z, right=+x
ZN=-18.965;ds,dapex=2.86,3.31;d0,d1=-1.17,.93;dm,dh=(d0+d1)/2,(d1-d0)/2;dt=lambda x:ds+(dapex-ds)*sqrt(max(0,1-((x-dm)/dh)**2))
TH=5.3
def ecol(x0,x1,yb,yt,n,m):
    f=lambda a:x0+(x1-x0)*a;y=lambda a,b:yb(f(a))+(yt(f(a))-yb(f(a)))*b
    grid('ends',lambda a,b:(f(a),y(a,b),ZN),lambda a,b:cuv('ENT',f(a)+HX,y(a,b)),n,m)
ecol(-HX,d0,lambda x:0,lambda x:TH,10,15);ecol(d1,HX,lambda x:0,lambda x:TH,11,15);ecol(d0,d1,dt,lambda x:TH,12,6)
dd_=.42
grid('ends',lambda a,b:(d0,ds*b,ZN-dd_*(1-a)),lambda a,b:cuv('ENT',d0+HX-.02-.22*(1-a),ds*b),2,9);grid('ends',lambda a,b:(d1,ds*b,ZN-dd_*a),lambda a,b:cuv('ENT',d1+HX+.02+.22*a,ds*b),2,9)
grid('ends',lambda a,b:(dm-dh*cos(pi*a),ds+(dapex-ds)*sin(pi*a),ZN-dd_*b),lambda a,b:cuv('ENT',dm-(dh+.02+.2*b)*cos(pi*a)+HX,ds+(dapex-ds+.02+.2*b)*sin(pi*a)),14,2)
quad('floor',(d0,0.002,ZN),(d1,0.002,ZN),(d0,0.002,ZN-dd_),None,1,rep=10.5)
grid('ends',lambda a,b:(d0+(d1-d0)*a,dt(d0+(d1-d0)*a*.9999)*b,ZN-dd_),lambda a,b:cuv('DOOR',.1+a*1.85,dt(d0+(d1-d0)*a*.9999)*b/3.31*3.24),14,8)
# tribune (choir gallery)
a2,b2=3.95,4.55;TD=2.6;Tz=ZN-TD
grid('ends',lambda a,b:((a2+(EA-a2)*b)*-cos(pi*a),TH+((b2+(EB-.05-b2)*b)*sin(pi*a)),ZN),lambda a,b:cuv('FL2X' if 0 else 'END',HX-(a2+(EA-a2)*b)*-cos(pi*a),TH+((b2+(EB-.05-b2)*b)*sin(pi*a))),32,3)
grid('ends',lambda a,b:(-a2*cos(pi*a),TH+b2*sin(pi*a),ZN-TD*b),lambda a,b:cuv('END',.3+8.4*a,3+b*2.6),32,8)
quad('ends',(-a2,TH,ZN),(a2,TH,ZN),(-a2,TH,Tz),('WOOD',0,1.9,0,1.9),.8)
bx=1.9;bt=lambda x:TH+3.3*sqrt(max(0,1-(x/bx)**2))+.2
for s0,s1 in((-a2,-bx),(bx,a2)): 
    g=lambda a:s0+(s1-s0)*(sin(pi/2*a) if s1>3 else 1-cos(pi/2*a));ht=lambda x:TH+b2*sqrt(max(0,1-(x/a2)**2));grid('ends',lambda a,b:(g(a),TH+(ht(g(a))-TH)*b,Tz),lambda a,b:cuv('ENT',g(a)+HX,1+(ht(g(a))-TH)*b),8,8)
grid('ends',lambda a,b:((lambda x:(x,bt(x)+(TH+b2*sqrt(1-(x/a2)**2)-bt(x))*b,Tz))(-bx+2*bx*a)),lambda a,b:cuv('ENT',2.6+3.8*a,3.6+1.5*b),14,3)
grid('metal',lambda a,b:(-bx+2*bx*a,TH+(bt(-bx+2*bx*a)-TH)*b,Tz-.3),lambda a,b:(a,b),10,6)
W_=('WOOD',0,1.9,0,1.9)
for x0,x1 in((-3.9,-1.05),(1.05,3.9)):
    box('ends',(x0,TH+.92,ZN-.16),(x1,TH+1.0,ZN-.04),.8,uvr=W_);box('ends',(x0,TH,ZN-.15),(x1,TH+.12,ZN-.05),.8,uvr=W_)
    for x in np.arange(x0+.1,x1,.19): box('ends',(x-.028,TH+.12,ZN-.128),(x+.028,TH+.92,ZN-.072),2,uvr=W_,skip='+y,-y')
box('ends',(-1.05,TH-.05,ZN-.9),(1.05,TH+2.75,ZN+.02),.6,uvr=W_);box('ends',(-1.15,TH+2.75,ZN-.95),(1.15,TH+2.9,ZN+.10),.8,uvr=W_)
for x in(-1.0,-.36,.36,1.0): box('ends',(x-.05,TH,ZN),(x+.05,TH+2.75,ZN+.08),1,uvr=W_)
for y in(.95,1.05,2.2): box('ends',(-1.05,TH+y,ZN),(1.05,TH+y+.07,ZN+.06),1,uvr=W_)
out={}
for m,d in M.items(): out[m]=dict(p=np.concatenate(d['p']).astype('f4'),n=np.concatenate(d['n']).astype('f4'),u=np.concatenate(d['u']).astype('f4'),i=np.concatenate(d['i']).astype('u4'),k=np.concatenate(d['k']))
# drop degenerate tris + sanity on winding
for m,d in out.items():
    t=d['p'][d['i'].reshape(-1,3)];n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);A=np.linalg.norm(n,axis=1)/2;keep=A>1e-7;d['i']=d['i'].reshape(-1,3)[keep].ravel();d['k']=d['k'][keep]
    nn=d['n'][d['i'].reshape(-1,3)].mean(1);print(m,len(d['p']),keep.sum(),'area %.1f'%A.sum(),'bad winding',int(((n[keep]*nn).sum(1)<0).sum()))
import pickle;pickle.dump(out,open('work/geo.pkl','wb'));json.dump(bz,open('work/beams.json','w'))
