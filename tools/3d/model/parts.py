"""Every part of the tin in the page's own space: millimetres, y up, z toward the lens, the closed tin standing on y=0.
numpy only. dict name -> (positions, normals, uv or None, faces)."""
import os, numpy as np, sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import tin_geo as G, pile as PL
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work','')
NOTCH_AT,BAND_AT=np.radians(250.),np.radians(222.)      # where the thumb notch and the side label's left edge sit
def rotz(v,a): c,s=np.cos(a),np.sin(a); return np.c_[v[:,0]*c-v[:,1]*s,v[:,0]*s+v[:,1]*c,v[:,2]]
web=lambda v:np.c_[v[:,0],v[:,2],-v[:,1]]
def part(r,a=0.):
    v,n,f=r[0],r[1],np.asarray(r[2]); uv=r[3] if len(r)>3 and isinstance(r[3],np.ndarray) and r[3].ndim==2 and r[3].shape[1]==2 and len(r[3])==len(v) else None
    return web(rotz(v,a)),web(rotz(n,a)),uv,f
def tri(f):
    f=np.asarray(f); return f if f.shape[1]==3 else np.vstack([f[:,[0,1,2]],f[:,[0,2,3]]])
def vnormals(v,f):
    t=tri(f); fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n=np.stack([sum(np.bincount(t[:,i],fn[:,k],len(v)) for i in range(3)) for k in range(3)],-1); return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def grid_faces(A,B):
    I,J=A.shape; q=[]; i,j=np.meshgrid(np.arange(I-1),np.arange(J-1),indexing='ij'); i,j=i.ravel(),j.ravel()
    return np.vstack([np.c_[A[i,j],A[i+1,j],A[i+1,j+1],A[i,j+1]],np.c_[B[i,j],B[i,j+1],B[i+1,j+1],B[i+1,j]]])
def pouch_mesh(s,v,step=1):
    """Pouch surface with smooth normals from the full mesh, every step-th row kept; uv = mm along and across the cloth, side in the sign of v."""
    n=vnormals(v,s.f); ii=np.unique(np.r_[0:len(s.x):step,len(s.x)-1]); jj=np.unique(np.r_[0:len(s.y):step,len(s.y)-1]); A,B=s.A[np.ix_(ii,jj)],s.B[np.ix_(ii,jj)]
    # both sides get their own points along the fold, so each keeps its own cloth coordinates
    idx=np.r_[A.ravel(),B.ravel()]; k=A.size; A2=np.arange(k).reshape(A.shape); B2=A2+k; X,Y=np.meshgrid(s.x[ii],s.y[jj],indexing='ij')
    uv=np.r_[np.c_[X.ravel(),Y.ravel()+20],np.c_[X.ravel(),-(Y.ravel()+20)]]; return v[idx],n[idx],uv,grid_faces(A2,B2)
def kabsch(a,b):
    ca,cb=a.mean(0),b.mean(0); U,_,Vt=np.linalg.svd((a-ca).T@(b-cb)); d=np.sign(np.linalg.det(U@Vt)); R=(U@np.diag([1,1,d])@Vt).T; return R,cb-R@ca
def pile(name='pile_a',step=2):
    d=np.load(P+name+'.npz'); X,R,kind=d['X'].astype(float),d['R'],d['kind']; S=[PL.Shape(n) for n in PL.VAR]
    h=X[...,2].mean((1,2)); ctr=np.hypot(*X[...,:2].mean((1,2)).T); top=int(np.argmax(h-.12*ctr))      # the one on top, nearest the middle: this is the pouch that gets lifted out
    out=[]
    for k in range(len(X)):
        if k==top: continue
        s=S[int(kind[k])]; v,n,uv,f=pouch_mesh(s,s.skin(X[k]),step); out.append((web(v),web(n),uv,f))
    H=PL.Shape('hero'); Rm,t=kabsch(H.node.reshape(-1,3),X[top].reshape(-1,3)); M=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
    return out,dict(R=M@Rm@M.T,t=M@t,top=top,h=h)
def hero(step=1):
    H=PL.Shape('hero'); v,n,uv,f=pouch_mesh(H,H.v,step); return web(v),web(n),uv,f
def merge(ps):
    V,N,U,F=[],[],[],[]; o=0
    for v,n,u,f in ps: V.append(v); N.append(n); U.append(u); F.append(np.asarray(f)+o); o+=len(v)
    return np.vstack(V),np.vstack(N),(np.vstack(U) if U[0] is not None else None),np.vstack(F)
def tin():
    r=dict(lid=part(G.lid_shell(),NOTCH_AT),disc=part(G.disc(168,3.2,np.radians(16)),NOTCH_AT),under=part(G.lid_under(160,3.),NOTCH_AT),base=part(G.base(168,2.4,np.radians(15))))
    r['front']=part(G.round_label(30.0,24.47,True,168)); r['back']=part(G.round_label(30.0,.40,False,120))
    r['bandT']=part(G.band(True,200),BAND_AT); r['bandL']=part(G.band(False,200),BAND_AT); return r
if __name__=='__main__':
    for k,(v,n,u,f) in tin().items(): print(k.ljust(6),len(v),'points',len(tri(f)),'triangles',v.min(0).round(2),v.max(0).round(2),'uv' if u is not None else '')
    ps,h=pile(); v,n,u,f=merge(ps); print('pile  ',len(v),'points',len(tri(f)),'triangles',v.min(0).round(2),v.max(0).round(2)); print('lifted pouch is number',h['top'],'height',h['h'][h['top']].round(1),'at',h['t'].round(2)); v,n,u,f=hero(); print('hero  ',len(v),len(tri(f)),v.min(0).round(2),v.max(0).round(2))
    t=v@h['R'].T+h['t']; print('hero in the tin',t.min(0).round(2),t.max(0).round(2),'widest',np.hypot(t[:,0],t[:,2]).max().round(2))
