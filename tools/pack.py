import pickle,numpy as np,json,gzip,cv2,os
G=pickle.load(open('work/baked.pkl','rb'));P=np.concatenate([d['p'] for d in G.values()]);lo=P.min(0);hi=P.max(0);H=dict(lo=lo.tolist(),hi=hi.tolist(),mats={});B=b''
BK=24.
for m,d in G.items():
    n=len(d['p']);p=np.round((d['p']-lo)/(hi-lo)*65535).astype('<u2');p=np.c_[p,np.zeros(n,'<u2')].astype('<u2');nn=np.c_[np.round(d['n']*127),np.zeros(n)].astype('i1');u=d['u'].astype('<f4')
    b=d['b'].copy();b=np.c_[np.sqrt(np.clip(b[:,:2]/BK,0,1)),np.clip(b[:,2],0,1),np.zeros(n)];b=np.round(b*65535).astype('<u2');i=d['i'].astype('<u2' if n<65536 else '<u4');assert n<65536
    o={};
    for k,a in(('p',p),('n',nn),('u',u),('b',b),('i',i)):
        while len(B)%4:B+=b'\0'
        o[k]=[len(B),a.size];B+=a.tobytes()
    H['mats'][m]=o
h=json.dumps(H).encode();h+=b' '*((4-(len(h)+4)%4)%4);raw=len(h).to_bytes(4,'little')+h+B;open('app/assets/geo.bin.gz','wb').write(gzip.compress(raw,9));print('geo',len(raw),os.path.getsize('app/assets/geo.bin.gz'))
for t,q in(('face',91),('infill',91),('ends',90),('floor',88),('plaster',88)):
    a=cv2.imread(f'tex/{t}.png');cv2.imwrite(f'app/assets/{t}.webp',a,[cv2.IMWRITE_WEBP_QUALITY,q]);print(t,a.shape,os.path.getsize(f'app/assets/{t}.webp')//1024,'KB')
cv2.imwrite('app/assets/detail.webp',cv2.imread('tex/plaster_h.png',0),[cv2.IMWRITE_WEBP_QUALITY,75])
