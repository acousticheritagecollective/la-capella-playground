import pickle,numpy as np,trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial
G=pickle.load(open('work/baked.pkl','rb'));S=trimesh.Scene()
Tx={k:Image.open(f'app/assets/{k}.webp').convert('RGB') for k in('face','infill','ends','floor','plaster')}
TX={'face':'face','infill':'infill','ends':'ends','floor':'floor','plaster':'plaster','chapel':'plaster'};N={'face':'nave_walls','infill':'bay_infills','ends':'end_walls','floor':'floor','plaster':'vault','chapel':'side_chapels','metal':'beams_tracks','sky':'oculus','sky_win':'end_window','led':'cove_led'}
for m,d in G.items():
    uv=d['u'].copy();uv[:,1]=1-uv[:,1];im=Tx.get(TX.get(m))
    if im is not None and im.width>4096: im=im.resize((4096,int(im.height*4096/im.width)),Image.LANCZOS)
    mat=PBRMaterial(name=N[m],baseColorTexture=im,baseColorFactor=None if im else {'metal':[36,38,42,255]}.get(m,[255,255,255,255]),metallicFactor=0.,roughnessFactor=.55 if m=='floor' else .9,emissiveFactor=[1,1,1] if m in('sky','sky_win','led') else None)
    g=trimesh.Trimesh(d['p'],d['i'].reshape(-1,3),vertex_normals=d['n'],process=False,visual=trimesh.visual.TextureVisuals(uv=uv,material=mat));S.add_geometry(g,node_name=N[m],geom_name=N[m])
for im in Tx.values(): im.format='JPEG'
open('model/la-capella-2026.glb','wb').write(S.export(file_type='glb'));print(S.extents)
