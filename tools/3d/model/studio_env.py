"""What the tin sees around it: a small round-the-world picture from where it floats. Three passes: directions (so the
mapping is measured, not assumed), the real studio photo behind black paper, and white paper lit by the softboxes."""
import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bl import *
import exr,time,json
D=470; s=clear(); t0=time.time(); root,lid,bs,o=blank_tin(plastic()); pose(root,55,-41,37); bpy.context.view_layer.update()
st=json.loads(json.dumps(STUDIO))
for k,v in st.items():
    if 'at' in v: p,r=mirror(root,v.pop('at'),D); q=p+r*v['dist']; v.update(d=tuple(q),dist=q.length)
json.dump(st,open(P+'studio.json','w'))
for ob in list(bpy.data.objects):
    if ob.name not in ('tin',): ob.hide_render=True
cam=bpy.data.cameras.new('pano'); cam.type='PANO'
(cam if hasattr(cam,'panorama_type') else cam.cycles).panorama_type='EQUIRECTANGULAR'; c=bpy.data.objects.new('pano',cam); s.collection.objects.link(c); s.camera=c; c.rotation_euler=(0,0,0)
W,H=256,128; s.render.resolution_x,s.render.resolution_y=W,H; s.render.resolution_percentage=100; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='32'; s.view_settings.view_transform='Raw'; s.render.film_transparent=False; s.render.engine='CYCLES'; cy=s.cycles; cy.device='GPU'; cy.use_denoising=False; cy.use_adaptive_sampling=False
def shot(name,spp): cy.samples=spp; s.render.filepath=P+'bake_'+name+'.exr'; bpy.ops.render.render(write_still=True); import OpenImageIO as oi; b=oi.ImageBuf(s.render.filepath); return b.get_pixels(oi.FLOAT)[:,:,:3].copy()
w=bpy.data.worlds.new('dir'); s.world=w; w.use_nodes=True; t=w.node_tree; t.nodes.clear(); tc=t.nodes.new('ShaderNodeTexCoord'); ma=t.nodes.new('ShaderNodeVectorMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=(.5,.5,.5); ma.inputs[2].default_value=(.5,.5,.5); bg=t.nodes.new('ShaderNodeBackground'); ou=t.nodes.new('ShaderNodeOutputWorld'); t.links.new(tc.outputs['Generated'],ma.inputs[0]); t.links.new(ma.outputs[0],bg.inputs[0]); t.links.new(bg.outputs[0],ou.inputs[0])
dirs=shot('env_dir',16)*2-1
L=shoot((0,0,0),room=1.0,lights=st); 
for k in st: L[k].hide_render=True
room=shot('env_room',64)
for k in st: L[k].hide_render=False
bpy.data.materials['paper'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.8,.8,.8,1); bpy.data.materials['paper'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0; cy.max_bounces=1; cy.diffuse_bounces=1
hdri(P+'dl/hdri_studio_small_09/studio_small_09_2k.hdr',.0001,(0,0,200)); paper=shot('env_paper',256)/.8
n=np.linalg.norm(dirs,axis=2); print('T',round(time.time()-t0,1),'dir length',n.min().round(3),n.max().round(3),'left-middle looks at',dirs[H//2,0].round(2),'centre',dirs[H//2,W//2].round(2),'top',dirs[2,W//2].round(2)); print('room mean',room.mean((0,1)).round(3),'max',room.max().round(1),'paper mean',paper.mean((0,1)).round(3),'max',paper.max().round(2))
np.savez_compressed(P+'bake_env.npz',dirs=dirs/n[...,None],room=room,paper=paper); print({k:[round(x,1) for x in v['d']] if max(map(abs,v['d']))>2 else v['d'] for k,v in st.items()})
