"""The page's still photographs, path traced from the same tin and the same pouches as the 3D stage.
  blender -b --factory-startup -P photos.py -- '[{"shot":"open","flavor":"mint","px":1600,"spp":400}]'
shot: open (the tin on a dark table, lid leaning on it, one pouch out) or pouch (one pouch in the air, clear background).
Here z is up, the table is z=0, x runs right and y away from the camera. Millimetres."""
import os, sys, json, time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bl import *
import pile as PL
R=lambda a,ax:Matrix.Rotation(math.radians(a),4,ax)
def fabric(name='fabric',grain=1.0,through=.22):
    """Nonwoven cloth: a thin sheet that scatters light and lets some through. The weave is the stage's own cloth tile (12 mm)."""
    m,t,b=node_mat(name); L=t.links; setin(b,Roughness=.92); b.inputs['Specular IOR Level'].default_value=.16; b.inputs['Sheen Weight'].default_value=.22; b.inputs['Sheen Roughness'].default_value=.5
    uv=t.nodes.new('ShaderNodeUVMap'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/12,1/12,1); tx=t.nodes.new('ShaderNodeTexImage'); tx.image=img(A+'cloth.webp',True); tx.interpolation='Cubic'; L.new(uv.outputs[0],mp.inputs[0]); L.new(mp.outputs[0],tx.inputs[0])
    sp=t.nodes.new('ShaderNodeSeparateColor'); L.new(tx.outputs[0],sp.inputs[0]); mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=.55; mr.inputs[2].default_value=1; mr.inputs[3].default_value=.76; mr.inputs[4].default_value=.93; L.new(sp.outputs[2],mr.inputs[0])
    mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=(1,.993,.976,1); L.new(mr.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],b.inputs['Base Color'])
    # red and green hold the weave's slopes (0.5 = flat, full scale 0.9), which is a normal map once blue is set to 1
    cc=t.nodes.new('ShaderNodeCombineColor'); L.new(sp.outputs[0],cc.inputs[0]); L.new(sp.outputs[1],cc.inputs[1]); cc.inputs[2].default_value=1; nm=t.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=grain; L.new(cc.outputs[0],nm.inputs[1]); L.new(nm.outputs[0],b.inputs['Normal'])
    tr=t.nodes.new('ShaderNodeBsdfTranslucent'); L.new(mx.outputs[2],tr.inputs[0]); ms=t.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value=through; out=t.nodes['Material Output']; L.new(b.outputs[0],ms.inputs[1]); L.new(tr.outputs[0],ms.inputs[2]); L.new(ms.outputs[0],out.inputs[0]); return m
def table(col=(.0062,.0066,.0072),rough=.36):
    """Dark honed stone: a soft, broken reflection."""
    m,t,b=node_mat('table'); L=t.links; setin(b,Base_Color=(*col,1),IOR=1.45); tc=t.nodes.new('ShaderNodeTexCoord')
    n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.05; n.inputs['Detail'].default_value=9; n.inputs['Roughness'].default_value=.62; L.new(tc.outputs['Object'],n.inputs[0]); mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=.3; mr.inputs[2].default_value=.7; mr.inputs[3].default_value=rough-.05; mr.inputs[4].default_value=rough+.08; L.new(n.outputs[0],mr.inputs[0]); L.new(mr.outputs[0],b.inputs['Roughness'])
    f=t.nodes.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=2.6; f.inputs['Detail'].default_value=8; f.inputs['Roughness'].default_value=.7; L.new(tc.outputs['Object'],f.inputs[0]); bu=t.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=.014; bu.inputs['Strength'].default_value=1; L.new(f.outputs[0],bu.inputs['Height']); L.new(bu.outputs[0],b.inputs['Normal'])
    s=3000; return mesh('table',np.array([[-s,-s,0],[s,-s,0],[s,s,0],[-s,s,0]],float),None,np.array([[0,1,2,3]]),None,m)
def cloth_uv(s):
    X,Y=np.meshgrid(s.x,s.y,indexing='ij'); uv=np.zeros((len(s.v),2)); uv[s.B.ravel()]=np.c_[X.ravel(),-Y.ravel()-20]; uv[s.A.ravel()]=np.c_[X.ravel(),Y.ravel()+20]; return uv
def pouch(name,s,v,mat): o=mesh(name,v,None,s.f,cloth_uv(s),mat); return o
def pouches(mat,parent):
    d=np.load(P+'pile_a.npz'); S={n:PL.Shape(n) for n in PL.VAR}; X=d['X'].astype(float); h=X[...,2].mean((1,2)); top=int(np.argmax(h-.12*np.hypot(*X[...,:2].mean((1,2)).T)))
    for k in range(18):
        if k==top: continue
        s=S[PL.VAR[int(d['kind'][k])]]; pouch('pouch%02d'%k,s,s.skin(X[k]),mat).parent=parent
def eye(elev,width,dist,at,azim=0,iris=None,focus=None,roll=0):
    """Long lens, width mm across at the subject. iris: radius of the lens opening in mm (6 is a 100 mm macro at f/8)."""
    e,a=math.radians(elev),math.radians(azim); d=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e))); c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); bpy.context.scene.collection.objects.link(o)
    o.matrix_world=Matrix.Translation(Vector(at)+d*dist)@R(azim,'Z')@R(90-elev,'X')@R(roll,'Z'); c.sensor_width=3600; c.lens=3600*dist/width; c.clip_start=1; c.clip_end=1e5
    if iris: c.dof.use_dof=True; c.dof.aperture_fstop=c.lens*1e-3/(2*iris); c.dof.focus_distance=dist if focus is None else (Vector(at)+d*dist-Vector(focus)).dot(d); c.dof.aperture_blades=9
    bpy.context.scene.camera=o; return o
def lamps(L,at=(0,0,10)):
    for k,v in L.items(): o=softbox(k,**v); o.location+=Vector(at)
def floor_rest(v): return -v[:,2].min()
def shot_open(g):
    fl=g('flavor','mint'); root,lid,bs,o=tin(fl,plastic(rough=.34),band_turn=math.radians(222)); bpy.context.view_layer.update()
    zs=[(ob.matrix_world@Vector(c)).z for k in ('lid','under') for ob in (o[k],) for c in ob.bound_box]; rim=max((o['base'].matrix_world@Vector(c)).z for c in o['base'].bound_box); low=min((o['lid'].matrix_world@Vector(c)).z for c in o['lid'].bound_box); print('T lid from',round(low,2),'to',round(max(zs),2),'base rim',round(rim,2))
    bx,by=g('tin',[18,-4]); root.matrix_world=Matrix.Translation((bx,by,0))@R(g('turn',-14),'Z')
    # the lid leans on the tin: its lower rim stands on the table at the front and its side rests on the tin's rim. 20.7 degrees is where
    # the two just touch; any flatter and the rim would cut through the lid.
    lean,way,spin,gap=g('lid',[20.8,166,-14,68]); d=Vector((math.cos(math.radians(way)),math.sin(math.radians(way)),0)); foot=Vector((bx,by,0))+d*gap; up=-d
    lid.parent=None; lid.matrix_world=Matrix.Translation(foot)@Matrix.Rotation(math.radians(lean),4,up.cross(Vector((0,0,1))))@Matrix.Translation(up*35.0+Vector((0,0,-low)))@R(spin,'Z')
    bpy.context.view_layer.update(); lid.location.z-=min((ob.matrix_world@v.co).z for ob in (o['lid'],o['bandT']) for v in ob.data.vertices)
    f=fabric(); pouches(f,root); H=PL.Shape('hero'); p=pouch('out',H,H.v,f); x,y,a=g('pouch',[14,-53,12]); p.matrix_world=Matrix.Translation((x,y,floor_rest(H.v)))@R(a,'Z')
    table(rough=g('rough',.36)); world((.86,.93,1.0),g('room',.012))
    L=dict(key=dict(d=(-.70,.42,.62),dist=330,w=230,h=260,L=3.4,col=(1.,.985,.96)), top=dict(d=(.16,.62,.80),dist=380,w=360,h=150,L=3.2,col=(1,1,1)), wall=dict(d=(.93,.10,.32),dist=330,w=80,h=330,L=4.2,col=(.96,.98,1.)), front=dict(d=(.1,-.86,.50),dist=620,w=420,h=260,L=1.5,col=(1,1,1)))
    for k,v in g('light',{}).items(): L[k].update(v)
    cam=eye(g('elev',44),g('w',142),g('dist',620),g('at',[11,-10,8]),g('azim',0),g('iris',6),g('focus',[-10,-34,14])); lamps(L,(bx*.4,by*.4,10))
    # one small lamp, placed where the lens sees it mirrored in the bolt: the varnish's satin glint, weak enough that the ink keeps its colour
    q=g('sheen',dict(at=[-15,31],dist=300,size=60,L=1.6 if fl=='mint' else 1.2)); bpy.context.view_layer.update(); M=lid.matrix_world; a=M@Vector((*q['at'],24.95)); n=(M.to_3x3()@Vector((0,0,1))).normalized(); v=(cam.matrix_world.translation-a).normalized(); r=(2*n.dot(v)*n-v).normalized()
    if q['L']: softbox('sheen',r,q['dist'],q['size'],q['size'],q['L'],(1.,.99,.975)).location+=a
def shot_pouch(g):
    f=fabric(grain=g('grain',1.0)); H=PL.Shape('hero'); p=pouch('pouch',H,H.v,f); p.matrix_world=R(g('yaw',0),'Z')@R(g('tip',56),'X')@R(g('spin',-18),'Z')@R(g('lean',0),'Y')
    world((.90,.95,1.),g('room',.03)); L=dict(key=dict(d=(-.86,-.24,.45),dist=130,w=80,h=80,L=11.,col=(1.,.985,.96)), top=dict(d=(.10,-.10,.98),dist=170,w=150,h=80,L=5.0,col=(1,1,1)), wall=dict(d=(.95,.15,-.10),dist=150,w=40,h=150,L=4.0,col=(.96,.98,1.)), front=dict(d=(.2,-.95,.2),dist=300,w=200,h=150,L=.8,col=(1,1,1)))
    for k,v in g('light',{}).items(): L[k].update(v)
    lamps(L,(0,0,0)); eye(g('elev',8),g('w',42.5),g('dist',300),g('at',[0,0,0]),0,g('iris',3),g('focus'),g('roll',0))
if __name__=='__main__':
    for a in json.loads(sys.argv[sys.argv.index('--')+1]):
        g=a.get; clear(); t0=time.time(); dict(open=shot_open,pouch=shot_pouch)[g('shot')](g); px=g('px',480); clear_bg=g('shot')=='pouch'
        render(g('out'),px,int(px*g('ratio',.75 if g('shot')=='open' else .56)),g('spp',48),view='Khronos PBR Neutral',exposure=g('ev',.3 if g('shot')=='open' else .1),transparent=clear_bg); print('T',g('out'),round(time.time()-t0,1),'s')
