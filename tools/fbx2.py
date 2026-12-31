import struct,zlib,numpy as np,pickle
b=open('raw/models/3d-models/capella.fbx','rb').read();v=int.from_bytes(b[23:27],'little')
H='<QQQB' if v>=7500 else '<IIIB';S=struct.calcsize(H)
def props(p,n):
    out=[]
    for _ in range(n):
        t=chr(b[p]);p+=1
        if t in 'YCIFDL':
            f={'Y':'h','C':'b','I':'i','F':'f','D':'d','L':'q'}[t];out.append(struct.unpack_from('<'+f,b,p)[0]);p+=struct.calcsize(f)
        elif t in 'fdlib':
            n2,enc,cl=struct.unpack_from('<III',b,p);p+=12;r=b[p:p+cl];p+=cl
            if enc:r=zlib.decompress(r)
            out.append(np.frombuffer(r,{'f':'<f4','d':'<f8','l':'<i8','i':'<i4','b':'i1'}[t],n2))
        else:
            l=struct.unpack_from('<I',b,p)[0];p+=4;out.append(b[p:p+l]);p+=l
    return out
def node(p):
    e,n,pl,nl=struct.unpack_from(H,b,p)
    if e==0:return None,p+S
    nm=b[p+S:p+S+nl].decode();q=p+S+nl;pr=props(q,n);q+=pl;ch=[]
    while q<e:
        c,q=node(q)
        if c is None:break
        ch.append(c)
    return(nm,pr,ch),e
p=27;T=[]
while True:
    n,p=node(p)
    if n is None:break
    T.append(n)
res={}
def walk(n,d=0):
    nm,pr,ch=n
    if d<4: print(' '*d*2,nm,[ (x if not isinstance(x,(bytes,np.ndarray)) else (x[:40] if isinstance(x,bytes) else x.shape)) for x in pr][:6])
    if nm=='Content' and pr and len(pr[0])>1000: open('work/scan_texture.jpg','wb').write(pr[0]);print('TEX',len(pr[0]))
    if nm in('Vertices','PolygonVertexIndex','UV','UVIndex'):res[nm]=pr[0]
    for c in ch:walk(c,d+1)
for n in T:
    if n[0] in('Objects',):walk(n)
np.savez('work/fbx.npz',**res)
for k,a in res.items():print(k,a.shape,a[:6])
V=res['Vertices'].reshape(-1,3);print(V.min(0),V.max(0))
from PIL import Image;print(Image.open('work/scan_texture.jpg').size)
