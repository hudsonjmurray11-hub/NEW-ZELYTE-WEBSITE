"""One pouch: a flat fabric tube, heat-sealed at both ends, then filled with a set amount of powder.
Simulation unit = 1 cm. Sizes are estimates from the photos: about 36 x 14 mm, seals about 3.2 mm."""
import os, sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bl import *
import time
def spacing(n,L,S,k=2.2):
    """x stations: tighter near the seals, where the creases are."""
    t=np.linspace(-1,1,4001); d=1+k*np.exp(-((np.abs(t)*L/2-(L/2-S-.12))/.22)**2); c=np.cumsum(d); c=(c-c[0])/(c[-1]-c[0]); return np.interp(np.linspace(0,1,n+1),c,t)*L/2
def tube(L,W,S,nx,ny,k=2.2):
    x=spacing(nx,L,S,k); y=np.linspace(-W/2,W/2,ny+1); V=[];idx={}
    for side in (0,1):
        for i in range(nx+1):
            for j in range(ny+1):
                if side and j in (0,ny): idx[(1,i,j)]=idx[(0,i,j)]; continue
                idx[(side,i,j)]=len(V); V.append((x[i],y[j],.012*(1-2*side)*(0 if j in(0,ny) else 1)))
    F=[]
    for i in range(nx):
        for j in range(ny):
            F.append([idx[(0,i,j)],idx[(0,i+1,j)],idx[(0,i+1,j+1)],idx[(0,i,j+1)]]); F.append([idx[(1,i,j)],idx[(1,i,j+1)],idx[(1,i+1,j+1)],idx[(1,i+1,j)]])
    A=np.array([[idx[(0,i,j)] for j in range(ny+1)] for i in range(nx+1)]); B=np.array([[idx[(1,i,j)] for j in range(ny+1)] for i in range(nx+1)])
    return np.array(V),F,A,B,x,y
if __name__=='__main__':
    a=json.loads(sys.argv[sys.argv.index('--')+1]); g=a.get
    L,W,S=3.6,1.42,.32; nx,ny=g('nx',96),g('ny',40); seed=g('seed',1); rng=np.random.default_rng(seed)
    V,F,A,B,x,y=tube(L,W,S,nx,ny); seal=np.abs(x)>L/2-S
    sew=[(int(A[i,j]),int(B[i,j])) for i in range(nx+1) if seal[i] for j in range(1,ny)]
    s=clear(); me=bpy.data.meshes.new('pouch'); me.from_pydata(V.tolist(),sew,F); me.update(); o=bpy.data.objects.new('pouch',me); s.collection.objects.link(o)
    fill=np.clip((L/2-S-np.abs(V[:,0]))/.10,0,1); vg=o.vertex_groups.new(name='fill')
    # powder never lies even: more at one end, a hollow somewhere
    lump=1+g('lump',.55)*np.sin(V[:,0]*rng.uniform(1.2,2.4)+rng.uniform(0,6))*np.cos(V[:,1]*rng.uniform(1.5,3)+rng.uniform(0,6))
    for i,w in enumerate(np.clip(fill*lump/1.55,0,1)): vg.add([i],float(w),'REPLACE')
    stiff=o.vertex_groups.new(name='stiff')
    for i,w in enumerate(np.where(np.abs(V[:,0])>L/2-S,1.,0.)): stiff.add([i],float(w),'REPLACE')
    n=np.zeros(len(V))
    for k in range(10): kx,ky,ph=rng.uniform(-14,14),rng.uniform(-14,14),rng.uniform(0,6); n+=np.sin(V[:,0]*kx+V[:,1]*ky+ph)
    co=V.copy(); co[:,2]+=n*.0022*np.clip((L/2-S-np.abs(V[:,0]))/.05,0,1); me.vertices.foreach_set('co',co.astype(np.float32).ravel()); me.update()
    m=o.modifiers.new('cloth','CLOTH'); c=m.settings; c.quality=g('q',10); c.mass=.10; c.tension_stiffness=c.compression_stiffness=g('ten',34); c.shear_stiffness=g('shear',14); c.bending_model='ANGULAR'; c.bending_stiffness=g('bend',.05); c.bending_stiffness_max=g('bendmax',30); c.vertex_group_bending='stiff'; c.tension_damping=c.compression_damping=9; c.shear_damping=6; c.bending_damping=.5; c.air_damping=3.0
    c.use_sewing_springs=True; c.sewing_force_max=60; c.use_pressure=True; c.vertex_group_pressure='fill'; c.use_pressure_volume=True; c.target_volume=g('vol',.92); c.pressure_factor=g('pf',1.5); m.collision_settings.use_collision=True; m.collision_settings.distance_min=.012; m.collision_settings.collision_quality=3; m.collision_settings.use_self_collision=False
    s.gravity=(0,0,0); N=g('frames',90); s.frame_start=1; s.frame_end=N; m.point_cache.frame_end=N
    for sg in (1,-1):   # two plates close on it, the way packing flattens a pouch
        pv=np.array([[-3,-2,0],[3,-2,0],[3,2,0],[-3,2,0]],float); pm_=bpy.data.meshes.new('pl'); pm_.from_pydata(pv.tolist(),[],[[3,2,1,0]] if sg>0 else [[0,1,2,3]]); pl=bpy.data.objects.new('plate%d'%sg,pm_); s.collection.objects.link(pl)
        cm=pl.modifiers.new('c','COLLISION'); pl.collision.thickness_outer=.012; pl.collision.cloth_friction=2; pl.collision.damping=.6
        for f,z in ((1,g('gap',.25)),(N-18,g('gap',.25)),(N,g('gap',.25)+.03)): pl.location.z=sg*z; pl.keyframe_insert('location',frame=f)
    t0=time.time()
    c.uniform_pressure_force=g('p0',.6); c.keyframe_insert('uniform_pressure_force',frame=1); c.uniform_pressure_force=0; c.keyframe_insert('uniform_pressure_force',frame=30)
    for f in range(1,N+1): s.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); q=np.zeros(len(V)*3,np.float32); e.data.vertices.foreach_get('co',q); q=q.reshape(-1,3)*10
    # press the seals: both layers onto one sheet, a hair apart
    up=q[A]; lo=q[B]; w=np.clip((np.abs(x)-(L/2-S-.05))/.07,0,1)[:,None,None]; w=w*w*(3-2*w); mid=(up+lo)/2; yy=y[None,:]*10; mid[...,2]+=w[...,0]*g('wave',.16)*(np.sin(yy*rng.uniform(.35,.6)+rng.uniform(0,6)+np.sign(x)[:,None]*1.7)+.5*np.sin(yy*rng.uniform(.8,1.3)+rng.uniform(0,6)))
    du=np.gradient(mid,axis=0); dv=np.gradient(mid,axis=1); nn=np.cross(du,dv); nn/=np.linalg.norm(nn,axis=2,keepdims=True)+1e-9; edge=np.minimum(1,np.minimum(np.arange(ny+1),ny-np.arange(ny+1))/1.)[None,:,None]
    up=up*(1-w)+(mid+nn*.085*edge)*w; lo=lo*(1-w)+(mid-nn*.085*edge)*w
    # the cut ends are a little ragged, and the two ends never sit square to each other
    r=rng.normal(0,1,(2,ny+1)); r=np.array([np.convolve(np.pad(v,2,'edge'),[.15,.7,.15,0,0],'same')[2:-2] for v in r])
    for k,i in enumerate((0,nx)): up[i,:,0]+=r[k]*.055; lo[i,:,0]+=r[k]*.055
    q2=q.copy(); q2[A]=up; q2[B]=lo; q2[A[:,0]]=(up[:,0]+lo[:,0])/2; q2[A[:,-1]]=(up[:,-1]+lo[:,-1])/2
    th=math.radians(g('twist',9)); bend=g('bow',.004); xx=q2[:,0]; an=th*(xx/18); y0,z0=q2[:,1].copy(),q2[:,2].copy(); q2[:,1]=y0*np.cos(an)-z0*np.sin(an); q2[:,2]=y0*np.sin(an)+z0*np.cos(an)-bend*xx*xx
    mids=np.abs(V[:,0])<.05; print('T sim',round(time.time()-t0,1),'verts',len(V),'thickness',np.ptp(q[mids,2]).round(2),'width at middle',np.ptp(q[mids,1]).round(2),'length',np.ptp(q2[:,0]).round(2),'mm')
    np.savez(P+'pouch_%s.npz'%g('out','a'),v=q2,rest=V*10,f=np.array(F),A=A,B=B,x=x*10,y=y*10)
    if g('shot',1):
        for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
        mt,t,b=node_mat('fab'); setin(b,Base_Color=(.80,.79,.77,1),Roughness=.85); b.inputs['Specular IOR Level'].default_value=.2; ob=mesh('p',q2,None,np.array(F),None,mt); ob.rotation_euler=(math.radians(-32),math.radians(g('ry',14)),math.radians(6))
        world((.4,.42,.45),.35); area('k',(-60,60,40),(0,0,0),30,60000); lens(44,300); render(P+'pouch_%s.png'%g('out','a'),760,400,40,view='Khronos PBR Neutral')
