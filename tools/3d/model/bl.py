"""Blender helpers: meshes from arrays, materials, studio, camera, render."""
import os, bpy, sys, math, numpy as np
from mathutils import Matrix, Vector
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work',''); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import tin_geo as G
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use=(d.type=='METAL')
    s.cycles.device='GPU'; return s
def mesh(name,v,n,f,uv=None,mat=None,parent=None,smooth=True):
    v=np.asarray(v,np.float32); m=bpy.data.meshes.new(name); f=np.asarray(f); k=f.shape[1]
    m.vertices.add(len(v)); m.vertices.foreach_set('co',v.ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index',f.ravel().astype(np.int32)); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start',np.arange(0,f.size,k,dtype=np.int32))
    m.update(calc_edges=True); m.shade_smooth()
    if uv is not None: l=m.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32)[f.ravel()].ravel())
    if n is not None: m.normals_split_custom_set_from_vertices(np.asarray(n,np.float32).tolist())
    o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o)
    if mat: m.materials.append(mat)
    if parent: o.parent=parent
    return o
def node_mat(name): m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; return m,t,t.nodes['Principled BSDF']
def setin(b,**k):
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
def plastic(name='pp',col=(.89,.885,.872),rough=.36,sss=.8,grain=.0011):
    m,t,b=node_mat(name); setin(b,Base_Color=(*col,1),Roughness=rough,IOR=1.49,Subsurface_Weight=sss,Subsurface_Scale=1.0); b.inputs['Subsurface Radius'].default_value=(1.5,1.35,1.15)
    if grain:
        tc=t.nodes.new('ShaderNodeTexCoord'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=5.5; n.inputs['Detail'].default_value=3; bu=t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=1; bu.inputs['Distance'].default_value=grain
        t.links.new(tc.outputs['Object'],n.inputs['Vector']); t.links.new(n.outputs['Fac'],bu.inputs['Height']); t.links.new(bu.outputs['Normal'],b.inputs['Normal'])
    return m
def area(name,loc,target,size,power,col=(1,1,1),sy=None):
    l=bpy.data.lights.new(name,'AREA'); l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size; l.energy=power; l.color=col; o=bpy.data.objects.new(name,l); bpy.context.scene.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def world(col=(.5,.5,.5),strength=1.0):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*col,1); w.node_tree.nodes['Background'].inputs[1].default_value=strength; return w
def camera(loc,target,lens=85,fstop=None,focus=None,shift=(0,0)):
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); bpy.context.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    c.lens=lens; c.clip_start=1; c.clip_end=20000; c.shift_x,c.shift_y=shift
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus or (Vector(target)-Vector(loc)).length
    bpy.context.scene.camera=o; return o
def render(path,w=900,h=900,spp=192,view='AgX',look='None',exposure=0,transparent=False,exr=False):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; c=s.cycles; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.008; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=16; c.diffuse_bounces=10; c.glossy_bounces=6; c.transmission_bounces=8
    s.render.film_transparent=transparent; s.view_settings.view_transform=view; s.view_settings.look=look; s.view_settings.exposure=exposure
    s.render.image_settings.file_format='OPEN_EXR' if exr else 'PNG'; s.render.image_settings.color_mode='RGBA' if transparent else 'RGB'; s.render.filepath=path; bpy.ops.render.render(write_still=True)
def empty(name): o=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(o); return o
def blank_tin(mat,labels=None,openlid=False):
    root=empty('tin'); lid=empty('lid'); lid.parent=root; bs=empty('basegrp'); bs.parent=root; o={}
    v,n,f,_=G.lid_shell(); o['lid']=mesh('lid',v,n,f,None,mat,lid)
    v,n,f,_=G.disc(); o['disc']=mesh('disc',v,n,f,None,mat,lid)
    v,n,f,_=G.lid_under(); o['under']=mesh('under',v,n,f,None,mat,lid)
    v,n,f,_=G.base(); o['base']=mesh('base',v,n,f,None,mat,bs)
    return root,lid,bs,o

# ---------- labelled tin, in the web stage's axes: x right, y up, z toward the camera ----------
A=os.path.join(P,'..','..','art','')
def img(path,data=False):
    i=bpy.data.images.load(path,check_existing=True); i.colorspace_settings.name='Non-Color' if data else 'sRGB'; return i
def label_mat(name,color,mask=None,rough=.60,bolt_rough=.24,grain=.0022,gscale=2.4,bolt_ior=1.62):
    m,t,b=node_mat(name); L=t.links; tx=t.nodes.new('ShaderNodeTexImage'); tx.image=img(color); tx.interpolation='Cubic'; L.new(tx.outputs[0],b.inputs['Base Color']); setin(b,Roughness=rough,IOR=1.46)
    tc=t.nodes.new('ShaderNodeTexCoord'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=gscale; n.inputs['Detail'].default_value=5; n.inputs['Roughness'].default_value=.6; L.new(tc.outputs['Object'],n.inputs['Vector'])
    bu=t.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=grain; bu.inputs['Strength'].default_value=1; L.new(n.outputs['Fac'],bu.inputs['Height']); L.new(bu.outputs['Normal'],b.inputs['Normal'])
    if mask:
        kt=t.nodes.new('ShaderNodeTexImage'); kt.image=img(mask,True); kt.interpolation='Cubic'; kt.extension='CLIP'; ku=t.nodes.new('ShaderNodeUVMap'); km=t.nodes.new('ShaderNodeMapping'); km.inputs['Scale'].default_value=(60/24,60/30.5,1); km.inputs['Location'].default_value=(-(30-12)/24,-(30-7.8)/30.5,0); L.new(ku.outputs[0],km.inputs[0]); L.new(km.outputs[0],kt.inputs[0]); k=t.nodes.new('ShaderNodeMapRange'); k.interpolation_type='SMOOTHSTEP'; k.inputs[1].default_value=.485; k.inputs[2].default_value=.515; L.new(kt.outputs[0],k.inputs[0]); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='FLOAT'; mx.inputs[2].default_value=rough; mx.inputs[3].default_value=bolt_rough; L.new(k.outputs[0],mx.inputs[0]); L.new(mx.outputs[0],b.inputs['Roughness']); mi=t.nodes.new('ShaderNodeMix'); mi.data_type='FLOAT'; mi.inputs[2].default_value=1.46; mi.inputs[3].default_value=bolt_ior; L.new(k.outputs[0],mi.inputs[0]); L.new(mi.outputs[0],b.inputs['IOR'])
        # the varnish: a raised lip and its own fine texture
        n2=t.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=2.6; n2.inputs['Detail'].default_value=4; L.new(tc.outputs['Object'],n2.inputs['Vector'])
        mu=t.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; L.new(n2.outputs['Fac'],mu.inputs[0]); L.new(k.outputs[0],mu.inputs[1]); ad=t.nodes.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; L.new(k.outputs[0],ad.inputs[0]); ad.inputs[1].default_value=1.6; L.new(mu.outputs[0],ad.inputs[2])
        b2=t.nodes.new('ShaderNodeBump'); b2.inputs['Distance'].default_value=.010; b2.inputs['Strength'].default_value=1; L.new(ad.outputs[0],b2.inputs['Height']); L.new(bu.outputs['Normal'],b2.inputs['Normal']); L.new(b2.outputs['Normal'],b.inputs['Normal'])
    return m
def tin(flavor,mat,band_turn=0.,front_turn=0.,name='tin'):
    """Closed tin whose own axes are the web model's: axis along +y. band_turn: angle of the art's left edge."""
    root,lid,bs,o=blank_tin(mat); root.name=name
    fm=label_mat(flavor+'_front',A+flavor+'-front.webp',A+'bolt.png'); sm=label_mat(flavor+'_side',A+flavor+'-side.webp'); km=label_mat(flavor+'_back',A+flavor+'-back.webp')
    v,n,f,uv,_=G.round_label(30.0,24.47,True); o['front']=mesh('front',v,n,f,uv,fm,lid); o['front'].rotation_euler[2]=front_turn
    v,n,f,uv,_=G.round_label(30.0,.40,False); o['back']=mesh('back',v,n,f,uv,km,bs)
    for top,p in ((True,lid),(False,bs)):
        v,n,f,uv,*_=G.band(top); k='bandT' if top else 'bandL'; o[k]=mesh(k,v,n,f,uv,sm,p); o[k].rotation_euler[2]=band_turn
    return root,lid,bs,o
YUP=Matrix.Rotation(-math.pi/2,4,'X')
def pose(root,pitch,yaw,roll,at=(0,0,0),center=12.5):
    """three.js Euler 'ZXY': spin on its own axis, tip toward the lens, lean in the picture plane. Turns about the tin's middle."""
    d=math.radians; R=Matrix.Rotation(d(roll),4,'Z')@Matrix.Rotation(d(pitch),4,'X')@Matrix.Rotation(d(yaw),4,'Y')
    root.matrix_world=Matrix.Translation(at)@R@Matrix.Translation((0,-center,0))@YUP
def hdri(path,strength=1.0,rot=(0,0,0),extra=None):
    """Panorama lighting. Blender's panoramas are z-up, the stage is y-up, so stand it up first."""
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; t=w.node_tree; tc=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=[math.radians(a) for a in rot]
    up=t.nodes.new('ShaderNodeMapping'); up.inputs['Rotation'].default_value=(math.pi/2,0,0); e=t.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(path)
    t.links.new(tc.outputs['Generated'],up.inputs['Vector']); t.links.new(up.outputs[0],mp.inputs['Vector']); t.links.new(mp.outputs[0],e.inputs['Vector']); bg=t.nodes['Background']; t.links.new(e.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=strength; return w
def lens(width_mm,dist,at=(0,0,0),fstop=None,focus=None):
    """Long lens straight down -z, framing width_mm across at the subject."""
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); bpy.context.scene.collection.objects.link(o); o.location=(at[0],at[1],at[2]+dist); c.sensor_width=36; c.lens=36*dist/width_mm; c.clip_start=1; c.clip_end=1e5
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus or dist
    bpy.context.scene.camera=o; return o

# ---------- the shoot ----------
STUDIO=dict(   # d: direction from the tin (x right, y up, z to the lens). at: aimed so that spot on the label mirrors it to the lens
 key  =dict(d=(-.86,.30,.41), dist=300, w=270, h=330, L=4.2, col=(1.0,.985,.96)),    # big box close by on the left: the falloff across the face is its distance
 sheen=dict(at=(-20,34), dist=240, w=40, h=40, L=22., col=(1.0,.99,.975)),           # small lamp whose only job is the bolt's varnish
 wall =dict(d=(.90,-.06,.40), dist=380, w=100, h=440, L=5.0, col=(.975,.988,1.0)),   # strip, right: rolls round the side wall
 edge =dict(d=(.95,.22,-.20), dist=380, w=70, h=420, L=6.0, col=(.975,.988,1.0)),    # strip, right and behind: the last sliver of edge
 top  =dict(d=(.10,.80,-.59), dist=420, w=520, h=130, L=10., col=(1,1,1)),           # hair light: lifts the far rim off the paper
 front=dict(d=(.25,.30,.92), dist=620, w=420, h=300, L=.6, col=(1,1,1)),             # weak front fill
)
def mirror(rt,xy,cam,z=24.47):
    """Where a point on the round label (mm from its centre, y up the art) sends the lens's gaze."""
    M=rt.matrix_world; p=M@Vector((xy[0],xy[1],z)); n=(M.to_3x3()@Vector((0,0,1))).normalized(); v=(Vector((0,0,cam))-p).normalized(); return p,(2*n.dot(v)*n-v).normalized()
def softbox(name,d,dist,w,h,L,col,hot=.35):
    """A lit panel, a little brighter in the middle, the way a real softbox is."""
    d=Vector(d).normalized(); m,t,b=node_mat('sb_'+name); t.nodes.remove(b); em=t.nodes.new('ShaderNodeEmission'); out=t.nodes['Material Output']; t.links.new(em.outputs[0],out.inputs[0]); em.inputs[0].default_value=(*col,1)
    tc=t.nodes.new('ShaderNodeTexCoord'); vm=t.nodes.new('ShaderNodeVectorMath'); vm.operation='DISTANCE'; vm.inputs[1].default_value=(.5,.5,0); t.links.new(tc.outputs['UV'],vm.inputs[0]); mr=t.nodes.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=0; mr.inputs[2].default_value=.72; mr.inputs[3].default_value=L*(1+hot); mr.inputs[4].default_value=L*(1-hot)
    lp=t.nodes.new('ShaderNodeNewGeometry'); ml=t.nodes.new('ShaderNodeMath'); ml.operation='MULTIPLY'; sb=t.nodes.new('ShaderNodeMath'); sb.operation='SUBTRACT'; sb.inputs[0].default_value=1; t.links.new(lp.outputs['Backfacing'],sb.inputs[1]); t.links.new(vm.outputs['Value'],mr.inputs[0]); t.links.new(mr.outputs[0],ml.inputs[0]); t.links.new(sb.outputs[0],ml.inputs[1]); t.links.new(ml.outputs[0],em.inputs[1])
    v=np.array([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]]); o=mesh('sb_'+name,v,None,np.array([[0,1,2,3]]),np.array([[0,0],[1,0],[1,1],[0,1]]),m); o.location=d*dist; o.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; return o
def backdrop(col,glow=2.0,floor=-150,back=-620):
    """Seamless paper: wall, curve, floor."""
    m,t,b=node_mat('paper'); setin(b,Base_Color=(*col,1),Roughness=.85); b.inputs['Specular IOR Level'].default_value=.25
    r=260; a=np.linspace(0,np.pi/2,20); pr=np.vstack([[[900,floor]],np.c_[back+r-r*np.sin(a),floor+r-r*np.cos(a)],[[back,1500]]]); x=np.linspace(-1300,1300,3)
    v=np.array([[xx,y,z] for z,y in pr for xx in x]); f=G.grid(len(pr),3,False); o=mesh('backdrop',v,None,f,None,m); return o
def srgb(h): c=np.array([int(h[i:i+2],16)/255 for i in (1,3,5)]); return tuple(np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))
NAVY=srgb('#173A66'); CHERRY=srgb('#6E1B2E')
def shoot(paper,room=.06,room_rot=(0,0,200),lights=STUDIO,which='studio_small_09'):
    hdri(P+f'dl/hdri_{which}/{which}_2k.hdr',room,room_rot); o={k:softbox(k,**v) for k,v in lights.items()}; o['paper']=backdrop(paper); return o
