"""Light transfer: for every point, how it answers light from each direction (real spherical harmonics, l<=2),
with shadowing, bounce light and the light that soaks through the plastic. Cycles does the physics, one bake per three terms."""
import os, sys,json,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bl import *
import parts as PT
M=np.array([1,.488603,.488603,.488603,.546274,.546274,.630784,.546274,.546274])
def sky():
    """World whose colour is a chosen direction polynomial. Directions are read in the page's axes."""
    s=bpy.context.scene; w=bpy.data.worlds.new('sh'); s.world=w; w.use_nodes=True; t=w.node_tree; t.nodes.clear(); L=t.links
    tc=t.nodes.new('ShaderNodeTexCoord'); sp=t.nodes.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'],sp.inputs[0])
    def op(o,a,b=None):
        n=t.nodes.new('ShaderNodeMath'); n.operation=o
        for i,v in enumerate((a,b)):
            if v is None: continue
            if isinstance(v,(int,float)): n.inputs[i].default_value=v
            else: L.new(v,n.inputs[i])
        return n.outputs[0]
    # this scene is built straight in page axes, so no swizzle
    X,Y,Z=sp.outputs; mul=lambda a,b:op('MULTIPLY',a,b); f=[None,mul(Y,.488603),mul(Z,.488603),mul(X,.488603),mul(mul(X,Y),1.092548),mul(mul(Y,Z),1.092548),mul(op('SUBTRACT',mul(mul(Z,Z),3.),1.),.315392),mul(mul(X,Z),1.092548),mul(op('SUBTRACT',mul(X,X),mul(Y,Y)),.546274)]
    bi=[1.0]+[op('ADD',mul(f[i],.5/float(M[i])),.5) for i in range(1,9)]
    cc=t.nodes.new('ShaderNodeCombineColor'); bg=t.nodes.new('ShaderNodeBackground'); out=t.nodes.new('ShaderNodeOutputWorld'); L.new(cc.outputs[0],bg.inputs[0]); L.new(bg.outputs[0],out.inputs[0])
    def pick(k):
        for c in range(3):
            v=bi[3*k+c]; i=cc.inputs[c]
            for l in list(i.links): L.remove(l)
            if isinstance(v,float): i.default_value=v
            else: L.new(v,i)
    return pick
def matte(name,alb,sss=0,rad=1.0):
    m,t,b=node_mat(name); setin(b,Base_Color=(alb,alb,alb,1),Roughness=1.0); b.inputs['Specular IOR Level'].default_value=0; b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(1,1,1); b.inputs['Subsurface Scale'].default_value=rad; b.inputs['Diffuse Roughness'].default_value=0; return m
def bake(objs,spp):
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='GPU'; c.samples=spp; c.use_adaptive_sampling=False; c.use_denoising=False; c.max_bounces=24; c.diffuse_bounces=20; c.transmission_bounces=12; c.caustics_reflective=c.caustics_refractive=False; c.sample_clamp_indirect=0
    pick=sky(); B={o.name:[] for o in objs}
    for o in objs:
        me=o.data
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        a=me.color_attributes.new('T','FLOAT_COLOR','POINT'); me.color_attributes.active_color=a; me.color_attributes.render_color_index=0
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bk=s.render.bake; bk.target='VERTEX_COLORS'; bk.use_pass_direct=bk.use_pass_indirect=True; bk.use_pass_color=False; bk.use_selected_to_active=False; bk.use_clear=True
    for k in range(3):
        pick(k); bpy.context.view_layer.update(); bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
        for o in objs: q=np.zeros(len(o.data.vertices)*4,np.float32); o.data.color_attributes['T'].data.foreach_get('color',q); B[o.name].append(q.reshape(-1,4)[:,:3].copy())
    out={}
    for n,b in B.items(): b=np.concatenate(b,1); T=M*(2*b-b[:,:1]); T[:,0]=b[:,0]/3.5449077; out[n]=T.astype(np.float32)
    return out
if __name__=='__main__':
    cfg,spp=sys.argv[sys.argv.index('--')+1],int(sys.argv[sys.argv.index('--')+2]); s=clear(); t0=time.time(); pp=matte('pp',.885,.8,1.2); film=matte('film',.93); cloth=matte('cloth',.86,.9,1.1); T=PT.tin(); ps,h=PT.pile(); obs=[]
    def add(n,p,m): v,nn,uv,f=p; o=mesh(n,v,nn,np.asarray(f),None,m); obs.append(o); return o
    mats=dict(front=film,back=film,bandT=film,bandL=film)
    lidset,baseset=('lid','disc','under','front','bandT'),('base','back','bandL')
    # Light only soaks through a body that is closed, so the lid (outside, underside, the plate under the disc) goes in as one
    # solid and the disc as another; what was baked is then handed back part by part.
    import tin_geo as G
    def solid(name,ks,extra):
        ps=[T[k] for k in ks]+[PT.part(e,PT.NOTCH_AT) for e in extra]; V,N,F,o=[],[],[],0
        for v,nn,_,f in ps: V.append(v); N.append(nn); F.append(PT.tri(f)+o); o+=len(v)
        add(name,(np.vstack(V),np.vstack(N),None,np.vstack(F)),pp); return name,list(ks),[len(T[k][0]) for k in ks]
    split=[]
    if cfg in('closed','lid'):
        split=[solid('lidbody',('lid','under'),[G.well()]),solid('discbody',('disc',),[G.disc_back()])]
        for k in ('front','bandT')+(baseset if cfg=='closed' else ()): add(k,T[k],mats.get(k,pp))
    if cfg in('base','full'):
        for k in baseset: add(k,T[k],mats.get(k,pp))
        add('pile',PT.merge(ps),cloth)
        if cfg=='full': v,n,u,f=PT.hero(2); add('hero',(v@h['R'].T+h['t'],n@h['R'].T,u,f),cloth)
    if cfg=='hero': add('hero',PT.hero(1),cloth)
    # The round label is lit on its own. In the bake it would keep light from coming back out of the plastic round it, and leave
    # a grey ring there; on the real tin white film lies flat on white plastic, and there is none.
    top=[o for o in obs if o.name=='front']; rest=[o for o in obs if o.name!='front']
    for o in top: o.hide_render=True
    r=bake(rest,spp)
    for o in top: o.hide_render=False
    if top: r.update(bake(top,spp))
    for n,ks,ls in split:
        q=r.pop(n); o=0
        for k,l in zip(ks,ls): r[k]=q[o:o+l]; o+=l
    np.savez(P+'bake_'+cfg+'.npz',**r); tot=sum(len(v) for v in r.values())
    print('T',cfg,round(time.time()-t0,1),'s',tot,'points;',' '.join('%s %.3f'%(k,v[:,0].mean()*3.5449) for k,v in r.items()))
