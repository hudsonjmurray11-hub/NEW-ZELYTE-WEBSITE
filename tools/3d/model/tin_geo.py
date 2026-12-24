"""ZELYTE tin, built from its cross-sections. Millimetres, z up, tin sits on z=0.

Printed on the label PDF: 70 mm across, 25 mm tall, 60 mm top and back labels, 230 x 18 mm side label.
Measured from the photos of the blank tin (about +-0.3 mm): lid/base split, groove, notch arc, disc size.
Everything else is an estimate made to match those photos.
"""
import numpy as np
TAU=2*np.pi

# ---------- cross-sections: polygons whose corners carry a fillet radius ----------
def fillet_path(pts, closed=False, da=np.radians(6), dl=None):
    """pts: list of (r,z,f). Returns primitives: ('L',a,b) and ('A',c,rad,a0,a1)."""
    n=len(pts); P=np.array([p[:2] for p in pts],float); F=[p[2] if len(p)>2 else 0 for p in pts]
    ent=[None]*n; prim=[]
    for i in range(n):
        if (not closed and i in (0,n-1)) or F[i]<=0: ent[i]=(P[i],P[i],None); continue
        a=P[i-1]-P[i]; b=P[(i+1)%n]-P[i]; la,lb=np.hypot(*a),np.hypot(*b); a/=la; b/=lb
        cosang=np.clip(a@b,-1,1); half=np.arccos(cosang)/2
        t=F[i]/np.tan(half); t=min(t,la*.999,lb*.999); rad=t*np.tan(half)
        bis=a+b; bis/=np.hypot(*bis); c=P[i]+bis*rad/np.sin(half); s=P[i]+a*t; e=P[i]+b*t
        a0=np.arctan2(*(s-c)[::-1]); a1=np.arctan2(*(e-c)[::-1]); d=(a1-a0+np.pi)%TAU-np.pi
        ent[i]=(s,e,('A',c,rad,a0,a0+d))
    m=n if closed else n-1
    for i in range(m):
        if ent[i][2] is not None and (closed or i>0): prim.append(ent[i][2])
        a,b=ent[i][1],ent[(i+1)%n][0]
        if np.hypot(*(b-a))>1e-6: prim.append(('L',a,b))
    return prim

def sample(prim, da=np.radians(7.5), dl=1.0, dmin=2, side=1, dlf=None):
    """Points, normals (side=1: left of travel, -1: right) and arc length along a primitive path."""
    pts=[];nrm=[]
    for p in prim:
        if p[0]=='L':
            a,b=p[1],p[2]; L=np.hypot(*(b-a)); k=max(1,int(np.ceil(L/(dlf(a,b) if dlf else dl)))); t=np.linspace(0,1,k+1)[:,None]; q=a+(b-a)*t
            d=(b-a)/L; nn=np.tile([-d[1],d[0]],(k+1,1))
        else:
            _,c,rad,a0,a1=p; k=max(dmin,int(np.ceil(abs(a1-a0)/da))); an=np.linspace(a0,a1,k+1); q=c+rad*np.c_[np.cos(an),np.sin(an)]
            s=1 if a1<a0 else -1; nn=s*np.c_[np.cos(an),np.sin(an)]
        if pts and np.hypot(*(pts[-1][-1]-q[0]))<1e-6 and nrm[-1][-1]@nn[0]>.9999: q,nn=q[1:],nn[1:]
        pts.append(q);nrm.append(nn)
    q=np.vstack(pts); n=np.vstack(nrm)*side; s=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
    return q,n,s

def sd_prims(prim, p):
    """Distance from points p (N,2) to a path."""
    best=np.full(len(p),1e9)
    for q in prim:
        if q[0]=='L':
            a,b=q[1],q[2]; ab=b-a; t=np.clip(((p-a)*ab).sum(1)/(ab@ab),0,1); d=np.sqrt(((p-a-t[:,None]*ab)**2).sum(1))
        else:
            _,c,rad,a0,a1=q; v=p-c; an=np.arctan2(v[:,1],v[:,0]); lo,hi=min(a0,a1),max(a0,a1); rel=(an-lo)%TAU
            on=rel<=hi-lo; d=np.abs(np.hypot(*v.T)-rad)
            e0=c+rad*np.array([np.cos(a0),np.sin(a0)]); e1=c+rad*np.array([np.cos(a1),np.sin(a1)])
            de=np.minimum(np.hypot(*(p-e0).T),np.hypot(*(p-e1).T)); d=np.where(on,d,de)
        best=np.minimum(best,d)
    return best
def inside(poly, p):
    r=np.zeros(len(p),bool); a=poly; b=np.roll(poly,-1,0)
    for (x0,y0),(x1,y1) in zip(a,b):
        if y0==y1: continue
        c=(y0>p[:,1])!=(y1>p[:,1]); r^=c&(p[:,0]<(x1-x0)*(p[:,1]-y0)/(y1-y0)+x0)
    return r

# ---------- the numbers ----------
Z_GAP0,Z_GAP1=11.20,13.40           # groove between base and lid, 2.2 mm in the photos
Z_TOP=25.0
def lid_wall(z):  return 35.0-(np.asarray(z)-Z_GAP1)*(0.16/11.6)     # a little draft, like any moulded part
def base_wall(z): return 34.88-(Z_GAP0-np.asarray(z))*(0.30/11.2)
LID=[(33.90,Z_GAP1,.22),(35.0,Z_GAP1,.30),(34.9007,20.6,0),(34.84,25.0,2.55),(31.86,24.94,.38),(31.74,22.15,.18),(30.60,22.05,0)]
DISC=[(0.0,24.36,0),(30.22,24.38,.06),(30.40,24.52,.10),(31.36,24.50,.32),(31.33,22.27,.12),(30.4,22.22,0)]      # it stands on the lid's ledge, a tenth of a millimetre clear
LID_UNDER=[(0.0,19.9,0),(29.6,19.9,.25),(29.75,19.1,.3),(30.55,19.1,.3),(30.7,19.9,.25),(33.84,19.9,.9),(33.90,Z_GAP1,.22),(35.0,Z_GAP1,.30)]
BASE=[(0.0,.50,0),(30.9,.50,.35),(31.15,0.0,.30),(34.55,0.0,1.35),(34.88,Z_GAP0,.38),(33.16,Z_GAP0,.22),(33.06,16.2,.35),(33.34,16.75,.25),(33.34,17.25,.25),(33.02,17.75,.35),
      (32.96,19.25,.36),(32.02,19.25,.36),(31.98,17.1,.35),(31.72,16.75,.35),(31.36,1.15,2.3),(28.45,1.15,.15),(28.3,1.36,.12),(27.95,1.36,.12),(27.8,1.15,.15),(0.0,1.12,0)]
EDGE=.14                            # how far inside its edge the notch's end wall turns flat
NOTCH=dict(a0=-np.radians(18.0),a1=np.radians(18.0),fil=1.75,step=.16)  # crisp step at a0, scooped at a1
LABEL_T=.10; Z_LAB0,Z_LAB1=3.5,21.5; Z_PERF=12.30

def lathe(q,n,th,flip=False):
    """Revolve a sampled profile. Returns verts, normals, quads."""
    c,s=np.cos(th),np.sin(th); R,Z=q[:,0],q[:,1]
    V=np.stack([np.outer(c,R),np.outer(s,R),np.tile(Z,(len(th),1))],-1); N=np.stack([np.outer(c,n[:,0]),np.outer(s,n[:,0]),np.tile(n[:,1],(len(th),1))],-1)
    V,N=V.reshape(-1,3),N.reshape(-1,3); return V,N,orient(V,N,grid(len(th),len(q),True,flip))
def orient(v,n,f):
    """Wind the faces so they look the same way as the normals."""
    a,b,c,d=(v[f[:,i]] for i in range(4)); fn=np.cross(c-a,d-b); return f[:,::-1] if ((fn*(n[f[:,0]]+n[f[:,2]])).sum(1)>0).mean()<.5 else f
def weld(v,n,f,tol=2e-3):
    """Join points that sit on top of each other and drop the faces that collapse. Quads that lose a corner become triangles
    (returned as quads with a repeated last index, which every user below understands)."""
    k=np.round(v/tol).astype(np.int64); _,first,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    acc=np.zeros((len(first),3)); np.add.at(acc,inv,n); acc/=np.maximum(np.linalg.norm(acc,axis=1,keepdims=True),1e-9)
    g=inv[f]; tri=np.vstack([g[:,[0,1,2]],g[:,[0,2,3]]]); ok=(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2]); tri=tri[ok]
    w=v[first]; ar=np.linalg.norm(np.cross(w[tri[:,1]]-w[tri[:,0]],w[tri[:,2]]-w[tri[:,0]]),axis=1); return w,acc,tri[ar>1e-7]
def grid(nu,nv,wrap,flip=False):
    i=np.arange(nu if wrap else nu-1); j=np.arange(nv-1); I,J=np.meshgrid(i,j,indexing='ij'); I2=(I+1)%nu
    a,b,c,d=I*nv+J,I2*nv+J,I2*nv+J+1,I*nv+J+1; F=np.stack([a,b,c,d],-1).reshape(-1,4)
    return F[:,::-1] if flip else F

# ---------- lid with its finger notch ----------
def smax(a,b,k):  # rounded intersection
    h=np.maximum(k-np.abs(a-b),0)/k; return np.maximum(a,b)+h*h*k*.25
_lid=fillet_path(LID); _lidpoly=None
def lid_sdf(p):
    """Signed distance to the lid shell with the notch cut out. p (N,3)."""
    global _lidpoly
    if _lidpoly is None:
        q,_,_=sample(_lid,da=np.radians(2),dl=.3); _lidpoly=np.vstack([q,[30.6,21.3],[33.9,21.3]])
    r=np.hypot(p[:,0],p[:,1]); rz=np.c_[r,p[:,2]]; d=sd_prims(_lid,rz); d=np.where(inside(_lidpoly,rz),-d,d)
    th=np.arctan2(p[:,1],p[:,0]); N=NOTCH; rm=33.2
    # floor: a shallow cone falling to the outside, so the wall ends in a crisp lip
    nz=np.array([.16,1.0]); nz/=np.hypot(*nz); fl=-((r-31.7)*nz[0]+(p[:,2]-22.42)*nz[1])      # negative above the floor
    e0=(N['a0']-th)*rm; e1=(th-N['a1'])*rm+.0                                                  # negative inside the arc
    def rnd(a,b,R):                                                                          # inside corner with radius R
        u=np.maximum(a+R,0); v=np.maximum(b+R,0); return np.minimum(np.maximum(a,b),-R)+np.hypot(u,v)
    cut=np.maximum(rnd(fl,e0,N['step']),rnd(fl,e1,N['fil']))
    return smax(d,-cut,.26)
def grad(f,p,h=2e-3):
    g=np.empty_like(p)
    for i in range(3):
        e=np.zeros(3); e[i]=h; g[:,i]=(f(p+e)-f(p-e))/(2*h)
    return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-9)

def notch_columns(n_far,fine):
    """Slices round the lid as (angle, floor height). Inside the notch the floor height is the fillet's; each end wall is
    a stack of slices at one angle with the floor rising to the rim."""
    N=NOTCH; r=33.2; R0,R1=N['step'],N['fil']; full=2.75
    fil=lambda x,R:R-np.sqrt(max(R*R-(R-x)**2,0)) if x<R else 0.
    c=[(N['a0']+x/r,None) for x in (-1.2,-.75,-.45,-.28,-.18,-.11,-.05)]
    c+=[(N['a0'],h) for h in (2.80,2.76,2.70,2.62,2.51,2.38,2.22,2.04,1.84,1.62,1.38,1.14,.90,.68,.48,.32,.22,R0)]
    c+=[(N['a0']+x/r,fil(x,R0)) for x in (.02,.05,.09,.13,.18)]
    x1=(N['a1']-N['a0'])*r; xs=np.r_[.35,.7,np.linspace(1.2,x1-R1-.4,max(6,int(x1/(TAU*r)*n_far)))]; c+=[(N['a0']+x/r,0.) for x in xs]
    c+=[(N['a1']-x/r,fil(x,R1)) for x in R1*(1-np.sin(np.linspace(0,np.pi/2,12)))[:-1]]
    c+=[(N['a1'],h) for h in (R1,1.95,2.15,2.35,2.5,2.62)]
    c+=[(N['a1']+x/r,None) for x in (.05,.11,.18,.28,.45,.75,1.2)]
    c+=[(a,None) for a in np.linspace(c[-1][0],c[0][0]+TAU,n_far)[1:-1]]
    return c

def lid_shell(n_far=360,fine=.05,dl=.5,da=np.radians(7.5)):
    q,n,s=sample(_lid,da=da,dl=dl,side=-1,dlf=lambda a,b:.12 if (max(a[0],b[0])<31.95 and abs(a[1]-b[1])>1) or min(a[1],b[1])>20.5 and min(a[0],b[0])>34.5 else dl); col=notch_columns(n_far,fine); N=NOTCH; r=33.2; th=np.array([c[0] for c in col])
    nt,ns=len(th),len(q); V=np.zeros((nt,ns,3)); act=np.zeros((nt,ns),bool)
    for i,(a,h) in enumerate(col):
        p=q.copy()
        if h is not None:
            fl=lambda R:22.42-(R-31.7)*.16+h
            up=(q[:,1]>fl(q[:,0]))&(q[:,0]>31.68)
            if up.any():
                i0,i1=np.nonzero(up)[0][[0,-1]]
                def cross(j,k):
                    f=lambda m:q[m,1]-fl(q[m,0]); t=f(j)/(f(j)-f(k)); return q[j]+(q[k]-q[j])*t,s[j]+(s[k]-s[j])*t
                w0,s0=cross(i0-1,i0); w1,s1=cross(i1,i1+1); t=(s[i0:i1+1]-s0)/(s1-s0); t=(t-t[0])/(t[-1]-t[0]) if i1>i0 else t; w=np.hypot(*(w1-w0))
                if i1-i0>4 and w>.6: e=EDGE/w; t[1:-1]=e+(1-2*e)*(t[1:-1]-t[1])/(t[-2]-t[1])
                p[i0:i1+1]=w0+(w1-w0)*t[:,None]
        d0=(a-N['a0'])*r; d1=(N['a1']-a)*r; act[i,3:-3]=min(d0,d1)>-.5
        V[i]=np.c_[p[:,0]*np.cos(a),p[:,0]*np.sin(a),p[:,1]]
    P=V.reshape(-1,3); A=act.reshape(-1)
    for _ in range(12):
        d=lid_sdf(P[A]); g=grad(lid_sdf,P[A]); P[A]-=np.clip(d,-.12,.12)[:,None]*g
    nr=np.stack([np.outer(np.cos(th),n[:,0]),np.outer(np.sin(th),n[:,0]),np.tile(n[:,1],(nt,1))],-1).reshape(-1,3); nr[A]=grad(lid_sdf,P[A])
    P,nr,f=weld(P,nr,orient(P,nr,grid(nt,ns,True,True))); return P,nr,f,(nt,ns)

def disc(n=240,dl=.8,da=np.radians(10)):
    q,nn,_=sample(fillet_path(DISC),da=da,dl=dl); q[0,0]=1e-4
    # a real pressed disc is never dead flat
    v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),True); return v,nv,f,(n,len(q))
def lid_under(n=180,dl=1.5):
    q,nn,_=sample(fillet_path(LID_UNDER),da=np.radians(15),dl=dl,side=-1); q[0,0]=1e-4
    k=len(q); q,nn=q[:k],nn[:k]; v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),False); return v,nv,f,(n,len(q))
def disc_back(n=168,dl=3.2):
    """Underside of the lift-off disc. Never seen; it makes the disc a solid plate, so light that soaks in comes back out."""
    q=np.c_[np.r_[30.4,np.linspace(30.,1.,12),1e-4],np.full(14,DISC[-1][1])]; nn=np.tile([0.,-1.],(14,1)); v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),True); return v,nv,f,(n,14)
def well(n=168):
    """Floor of the hollow under the disc: the top of the lid's own plate. Never seen; closes the lid into a solid."""
    q,nn,_=sample(fillet_path([(30.60,22.05,0),(30.48,21.2,.12),(0.0,21.2,0)]),da=np.radians(20),dl=3.,side=-1); q[-1,0]=1e-4; nn=np.where((nn[:,1:]<0),-nn,nn); v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),True); return v,nv,f,(n,len(q))
def base(n=360,dl=.6,da=np.radians(9)):
    q,nn,_=sample(fillet_path(BASE),da=da,dl=dl,side=-1); q[0,0]=q[-1,0]=1e-4
    v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),False); return v,nv,f,(n,len(q))

# ---------- side label: one 230 x 18 mm strip, perforated at the groove ----------
def band_r(z):
    """Radius of the side label's face: stuck to lid and base, pulled taut and slightly in over the groove."""
    z=np.asarray(z,float); lo,hi=Z_GAP0-.30,Z_GAP1+.24
    a,b=base_wall(lo),lid_wall(hi); t=np.clip((z-lo)/(hi-lo),0,1); s=t*t*(3-2*t)
    r=np.where(z<=lo,base_wall(z),np.where(z>=hi,lid_wall(z),a+(b-a)*s-.13*np.sin(np.pi*t)**1.5)); return r+LABEL_T
R_BAND=35.0+LABEL_T; U_START=9.2; U_TOTAL=230.0; TURN=TAU*R_BAND
LAP=.02                              # how much the lap stands proud: film is thin, and it is pressed flat
def band(top,nth=360):
    """Half of the side label. u runs 9.2..230 mm along the art; its end lies over its start. Its long edge and its end are
    closed down to the plastic (the first or last row, the last column); along the tear it is open."""
    if top: zs=np.r_[Z_LAB1,Z_LAB1,Z_LAB1-.03,Z_LAB1-.1,np.linspace(Z_LAB1-.6,Z_GAP1+.5,9),np.linspace(Z_GAP1+.24,Z_PERF+.012,8)]; e=[(0,-LABEL_T-.06,0,1),(1,-.018,.55,.84)]
    else:   zs=np.r_[np.linspace(Z_PERF-.012,Z_GAP0-.30,8),np.linspace(Z_GAP0-.5,Z_LAB0+.6,9),Z_LAB0+.1,Z_LAB0+.03,Z_LAB0,Z_LAB0]; e=[(-1,-LABEL_T-.06,0,-1),(-2,-.018,.55,-.84)]
    us=np.unique(np.r_[np.linspace(U_START,U_TOTAL,nth),np.linspace(TURN+U_START-1.6,TURN+U_START+1.6,9),U_TOTAL-.03,U_TOTAL-.1]); us=np.r_[us[us<=U_TOTAL],U_TOTAL+.004]
    R=band_r(zs); dz=np.gradient(band_r(np.linspace(zs.max(),zs.min(),400)),np.linspace(zs.max(),zs.min(),400)); dz=np.interp(-zs,-np.linspace(zs.max(),zs.min(),400),dz); lift=LAP*(lambda t:t*t*(3-2*t))(np.clip((us-(TURN+U_START-1.2))/2.0,0,1)); lift[-1]=-.02
    nn=np.c_[np.ones_like(dz),-dz]
    for i,dr,a,b in e: R[i]+=dr; nn[i]=(a,b)
    nn/=np.linalg.norm(nn,axis=1,keepdims=True); th=us/R_BAND; V=np.zeros((len(us),len(zs),3)); N=np.zeros_like(V); UV=np.zeros((len(us),len(zs),2))
    for i,(a,l) in enumerate(zip(th,lift)):
        r=R+l; c,s=np.cos(a),np.sin(a); V[i]=np.c_[r*c,r*s,zs]; N[i]=np.c_[nn[:,0]*c,nn[:,0]*s,nn[:,1]]; UV[i]=np.c_[np.full(len(zs),min(us[i],U_TOTAL)/U_TOTAL),(zs-Z_LAB0)/(Z_LAB1-Z_LAB0)]
    N[-1]=.35*N[-1]+.94*np.array([-np.sin(th[-1]),np.cos(th[-1]),0])
    f=grid(len(us),len(zs),False,True); return V.reshape(-1,3),N.reshape(-1,3),f,UV.reshape(-1,2),(len(us),len(zs)),us,zs,lift

def round_label(r,z,up,n=144,rings=None):
    """A 60 mm round label: face plus its thin rounded edge. uv: 0..1 over the 60 mm square, art upright along +y."""
    rings=rings if rings is not None else np.r_[0,4,8,12,16,20,23,25.5,27.2,28.4,29.2,29.7,r-.05]
    s=1 if up else -1; prof=[(x,z,0,s) for x in rings]+[(r-.015,z-s*.012,.6,.8*s),(r,z-s*.05,1,0),(r,z-s*LABEL_T,1,0)]
    q=np.array([(a,b) for a,b,_,_ in prof]); nn=np.array([(c,d) for _,_,c,d in prof],float); q[0,0]=1e-4
    v,nv,f=lathe(q,nn,np.linspace(0,TAU,n,endpoint=False),not up); uv=np.c_[(v[:,0]*(1 if up else -1))/60+.5,v[:,1]/60+.5]; return v,nv,f,uv,(n,len(q))
