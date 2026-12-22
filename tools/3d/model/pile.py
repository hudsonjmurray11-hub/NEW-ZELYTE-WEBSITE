"""Eighteen pouches settle into the tin. Each is a sheet of soft beads (its own thickness at every point),
free to bend but not to stretch; beads of different pouches push each other apart. Millimetres."""
import os, numpy as np, sys, time, warnings; warnings.filterwarnings('ignore')
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work','')
VAR=['v1','v2','v3','v4','v5']; rng=np.random.default_rng(int(sys.argv[1]) if __name__=='__main__' and len(sys.argv)>1 else 4)
def spline(xk,x):
    """Matrix taking values at knots xk to a natural cubic spline at x (straight beyond the ends), and its slope."""
    n=len(xk); h=np.diff(xk); A=np.zeros((n,n)); B=np.zeros((n,n)); A[0,0]=A[-1,-1]=1
    for i in range(1,n-1): A[i,i-1]=h[i-1]; A[i,i]=2*(h[i-1]+h[i]); A[i,i+1]=h[i]; B[i,i-1]=6/h[i-1]; B[i,i]=-6/h[i-1]-6/h[i]; B[i,i+1]=6/h[i]
    M=np.linalg.solve(A,B); I=np.eye(n); W=np.zeros((len(x),n)); D=np.zeros((len(x),n))
    for r,q in enumerate(x):
        if q<=xk[0]: s=(I[1]-I[0])/h[0]-h[0]/6*(2*M[0]+M[1]); W[r]=I[0]+s*(q-xk[0]); D[r]=s; continue
        if q>=xk[-1]: s=(I[-1]-I[-2])/h[-1]+h[-1]/6*(M[-2]+2*M[-1]); W[r]=I[-1]+s*(q-xk[-1]); D[r]=s; continue
        i=min(np.searchsorted(xk,q,'right')-1,n-2); a=(xk[i+1]-q)/h[i]; b=1-a; W[r]=a*I[i]+b*I[i+1]+((a**3-a)*M[i]+(b**3-b)*M[i+1])*h[i]**2/6; D[r]=(I[i+1]-I[i])/h[i]+(-(3*a*a-1)*M[i]+(3*b*b-1)*M[i+1])*h[i]/6
    return W,D
def frames(Tu,Tv):
    n=np.cross(Tu,Tv); n/=np.linalg.norm(n,axis=-1,keepdims=True); u=Tu/np.linalg.norm(Tu,axis=-1,keepdims=True); return np.stack([u,np.cross(n,u),n],-1)
class Shape:
    def __init__(s,name):
        d=np.load(P+'pouch_%s.npz'%name); s.v=d['v'].astype(float); s.f=d['f']; s.A,s.B,s.x,s.y=d['A'],d['B'],d['x'],d['y']; up,lo=s.v[s.A],s.v[s.B]; s.mid=(up+lo)/2; th=np.linalg.norm(up-lo,axis=2)/2
        ny=len(s.y)-1; s.uk=np.linspace(-17.3,17.3,18); s.vk=np.linspace(-1,1,9)*.95
        s.Wu,s.Du=spline(s.uk,s.x); s.Wv,s.Dv=spline(s.vk,s.y/7.1)
        bi=lambda F,u,v: np.array([[np.array([np.interp(vv,s.y/7.1,np.array([np.interp(uu,s.x,F[:,j]) for j in range(ny+1)])) for vv in v]) for uu in u]])[0]
        s.node=np.stack([bi(s.mid[...,k],s.uk,s.vk) for k in range(3)],-1); s.r=np.maximum(bi(th,s.uk,s.vk)+.06,.42)
    def skin(s,N):
        """Dress the settled sheet in the full pouch."""
        f=lambda G:(np.einsum('ui,vj,ijk->uvk',s.Wu,s.Wv,G),frames(np.einsum('ui,vj,ijk->uvk',s.Du,s.Wv,G),np.einsum('ui,vj,ijk->uvk',s.Wu,s.Dv,G)))
        p0,R0=f(s.node); p1,R1=f(N); out=np.zeros_like(s.v)
        for G in (s.B,s.A): out[G]=p1+np.einsum('uvab,uvb->uva',R1,np.einsum('uvba,uvb->uva',R0,s.v[G]-p0))
        return out
if __name__=='__main__':
    t0=time.time(); S=[Shape(n) for n in VAR]; K=18; kind=np.array([i%5 for i in rng.permutation(K)]); I,J=S[0].node.shape[:2]
    X=np.zeros((K,I,J,3)); R=np.zeros((K,I,J)); rest=np.zeros((K,I,J,3))
    ang=rng.uniform(0,np.pi); order=[]
    for k in range(K):
        layer,slot=divmod(k,3); s=S[kind[k]]; n=s.node.copy()
        if slot==0: ang+=np.radians(rng.uniform(48,78))
        if rng.random()<.5: n=n*[1,-1,-1]           # some land face down
        a=ang+np.radians(rng.normal(0,9)); t=np.radians(rng.normal(0,7,2)); c,q=np.cos(a),np.sin(a)
        off=np.array([rng.normal(0,2.2),(slot-1)*14.2+rng.normal(0,.7),0]); m=n@np.array([[np.cos(t[0]),0,-np.sin(t[0])],[0,1,0],[np.sin(t[0]),0,np.cos(t[0])]]).T; m=m@np.array([[1,0,0],[0,np.cos(t[1]),-np.sin(t[1])],[0,np.sin(t[1]),np.cos(t[1])]]).T
        m=m+off; X[k]=np.stack([m[...,0]*c-m[...,1]*q,m[...,0]*q+m[...,1]*c,m[...,2]+5+layer*8.5+rng.uniform(0,2.5)],-1); R[k]=s.r; rest[k]=s.node
    V=np.zeros_like(X); L=lambda a,b:np.linalg.norm(a-b,axis=-1)
    links=[]   # slices, so whole families of springs solve at once
    for di,dj,k in ((1,0,.9),(0,1,.9),(1,1,.5),(1,-1,.5),(2,0,.4),(0,2,.6),(4,0,.3),(0,4,.5)):
        for ph in range(2):
            for pj in range(2 if dj else 1):
                i=np.arange(0,I-di); i=i[(i//max(di,1))%2==ph] if di else i[(i%1==0)] if ph==0 else i[:0]; j=np.arange(max(0,-dj),J-max(dj,0)); j=j[(j//abs(dj))%2==pj] if dj and not di else (j if pj==0 else j[:0])
                if len(i) and len(j): a=np.ix_(np.arange(K),i,j); b=np.ix_(np.arange(K),i+di,j+dj); links.append((a,b,L(rest[a],rest[b])[...,None],k))
    owner=np.repeat(np.arange(K),I*J); rr=R.reshape(-1); same=owner[:,None]==owner[None,:]; rs=(rr[:,None]+rr[None,:]).astype(np.float32); FL=1.15; WALL=31.35; STIFF=float(sys.argv[4]) if len(sys.argv)>4 else .15; dt=.012; steps=int(sys.argv[2]) if len(sys.argv)>2 else 420
    for st in range(steps):
        V[...,2]-=9.8*18*dt; V*=.965 if st<steps*.7 else .90; X0=X.copy(); X=X+V*dt*1.0
        for it in range(3):
            for a,b,l,k in links:
                d=X[b]-X[a]; n=np.linalg.norm(d,axis=-1,keepdims=True); c=d*(k*.5*(n-l)/np.maximum(n,1e-6)); X[a]+=c; X[b]-=c
            c0=rest.mean((1,2),keepdims=True); c1=X.mean((1,2),keepdims=True); H=np.einsum('kija,kijb->kab',rest-c0,X-c1); U,_,Vt=np.linalg.svd(H); dd=np.sign(np.linalg.det(np.einsum('kab,kbc->kac',U,Vt))); U[:,:,2]*=dd[:,None]; Q=np.einsum('kab,kbc->kac',U,Vt)
            X+=STIFF*(np.einsum('kija,kab->kijb',rest-c0,Q)+c1-X)
            x=X.reshape(-1,3).astype(np.float32); g=(x*x).sum(1); D2=g[:,None]+g[None,:]-2*(x@x.T); hit=(D2<rs*rs)&~same; ii,jj=np.nonzero(hit)
            if len(ii):
                d=x[ii]-x[jj]; n=np.sqrt(np.maximum(D2[ii,jj],1e-6)); w=(rs[ii,jj]-n)/n*.5; push=np.stack([np.bincount(ii,d[:,k]*w,len(x)) for k in range(3)],-1); cnt=np.bincount(ii,minlength=len(x)); X+=(push/np.maximum(cnt*.55,1)[:,None]).reshape(X.shape)
                if it==2: fr=np.minimum(cnt,1).reshape(K,I,J,1)*.35; mv=X-X0; X=X-mv*fr*np.array([1,1,.15])
            z=FL+R; low=X[...,2]<z; X[...,2]=np.maximum(X[...,2],z); q=np.hypot(X[...,0],X[...,1]); lim=WALL-R; o=q>lim; X[...,:2]=np.where(o[...,None],X[...,:2]*(lim/np.maximum(q,1e-6))[...,None],X[...,:2])
            X[...,:2]=np.where(low[...,None],X0[...,:2]+(X[...,:2]-X0[...,:2])*.4,X[...,:2])
            if st>steps*.45: top=max(17.6,24-(st-steps*.45)*.12); X[...,2]=np.minimum(X[...,2],top-R)
        V=(X-X0)/dt; sp=np.linalg.norm(V,axis=-1,keepdims=True); V*=np.minimum(1,260/np.maximum(sp,1e-6))
    x=X.reshape(-1,3); D=np.sqrt(np.maximum(((x[:,None,:]-x[None,:,:])**2).sum(-1),0)); pen=np.where(same,0,np.maximum(rs-D,0)); print('T pile',round(time.time()-t0,1),'top of pile',(X[...,2]+R).max().round(2),'mm; deepest overlap',pen.max().round(2),'mm; mean speed',np.abs(V).mean().round(2))
    np.savez(P+(sys.argv[3] if len(sys.argv)>3 else 'pile')+'.npz',X=X,R=R,kind=kind)
