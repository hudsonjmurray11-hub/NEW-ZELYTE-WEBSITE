"""Clean the bake and hand every part to the packer. The tin is round, so points that share a place on its outline share
their light: averaging them round the tin takes the render noise out without blurring anything. numpy only."""
import os, numpy as np, json, sys, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import parts as PT, tin_geo as G, pile as PL
NB=168
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work','')
def to_poly(T):
    v=.488603*T[:,[3,1,2]]; M=np.zeros((len(T),3,3)); M[:,0,1]=M[:,1,0]=.546274*T[:,4]; M[:,1,2]=M[:,2,1]=.546274*T[:,5]; M[:,0,2]=M[:,2,0]=.546274*T[:,7]
    M[:,2,2]=.630784*T[:,6]; M[:,0,0]=-.315392*T[:,6]+.546274*T[:,8]; M[:,1,1]=-.315392*T[:,6]-.546274*T[:,8]; return T[:,0].copy(),v,M
def to_sh(c,v,M):
    T=np.zeros((len(c),9)); T[:,0]=c; T[:,3],T[:,1],T[:,2]=v[:,0]/.488603,v[:,1]/.488603,v[:,2]/.488603; T[:,4]=M[:,0,1]/.546274; T[:,5]=M[:,1,2]/.546274; T[:,7]=M[:,0,2]/.546274; T[:,6]=M[:,2,2]/.630784; T[:,8]=(M[:,0,0]-M[:,1,1])/(2*.546274); return T
def spin(T,a):
    """Turn each point's answer about the tin's axis by its own angle a."""
    c,v,M=to_poly(T); s,k=np.sin(a),np.cos(a); R=np.zeros((len(a),3,3)); R[:,0,0]=k; R[:,0,2]=s; R[:,1,1]=1; R[:,2,0]=-s; R[:,2,2]=k; return to_sh(c,np.einsum('nij,nj->ni',R,v),np.einsum('nij,njk,nlk->nil',R,M,R))
def azim(v): return np.arctan2(v[:,2],v[:,0])           # turning by +azim about y brings a point to the +x side
def round_mean(v,n,T,skip=None,extra=None):
    a=azim(v); L=spin(T,a); r=np.hypot(v[:,0],v[:,2]); nr=(n[:,0]*v[:,0]+n[:,2]*v[:,2])/np.maximum(r,1e-6); key=np.round(np.c_[r,v[:,1],nr,n[:,1]]/[.004,.004,.04,.04]).astype(np.int64)
    if skip is not None: key=np.c_[key,skip]
    _,inv,cnt=np.unique(key,axis=0,return_inverse=True,return_counts=True); inv=inv.ravel(); m=np.stack([np.bincount(inv,L[:,k])/cnt for k in range(T.shape[1])],-1); out=spin(m[inv],-a)
    if skip is not None: out=np.where(skip[:,None],T,out)
    return out,cnt[inv]
def neighbours(f,n):
    t=PT.tri(f); e=np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); return np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]]
def smooth(v,n,f,T,it=3,only=None,sn=.12):
    i,j=neighbours(f,n); w=np.exp(-(1-(n[i]*n[j]).sum(1))/sn)
    for _ in range(it):
        S=np.stack([np.bincount(i,w*T[j,k],len(v)) for k in range(T.shape[1])],-1); W=np.bincount(i,w,len(v))[:,None]; N=(T+S)/(1+W); T=N if only is None else np.where(only[:,None],N,T)
    return T
def lambert(n):
    x,y,z=n.T; return np.c_[np.full(len(n),.282095),.325735*y,.325735*z,.325735*x,.273137*x*y,.273137*y*z,.078848*(3*z*z-1),.273137*x*z,.1365685*(x*x-y*y)]
def cloth(n,uv,T,pouches,solid=.5):
    """The bake lets thin cloth pass nearly all of its light. Pressed seals send most of it back, and the filling makes the body more solid."""
    k=len(T)//pouches//2; i=np.arange(len(T)); opp=np.where((i//k)%2==0,i+k,i-k); w=np.clip((np.abs(uv[:,0])-14.1)/.8,0,1)[:,None]; w=w*w*(3-2*w)
    T=T+w*(.66*(T[opp]-T)); ao=np.clip(T[:,:1]*3.5449/1.12,0,1); return (1-solid)*T+solid*ao*lambert(n)*1.06
def ratio(a,b): return np.clip(a[:,0]/np.maximum(b[:,0],.02),0,1.25)
if __name__=='__main__':
    B={k:dict(np.load(P+'bake_'+k+'.npz')) for k in ('closed','lid','base','full','hero')}; T=PT.tin(); ps,h=PT.pile(); out={}
    d2r=np.pi/180; seam=lambda v:np.abs((np.degrees(np.arctan2(-v[:,2],v[:,0]))-250+180)%360-180)     # degrees from the middle of the notch
    def put(name,p,T9,k=None,k2=None): v,n,uv,f=p; out[name]=dict(v=v,n=n,uv=uv,f=PT.tri(f),T=T9,k=np.ones(len(v)) if k is None else k,k2=np.ones(len(v)) if k2 is None else k2)
    for nm in ('lid','disc','under','front','bandT'):
        v,n,uv,f=T[nm]; near=seam(v)<24 if nm in('lid','disc') else None; o,c=round_mean(v,n,B['lid'][nm].astype(float),near); q,_=round_mean(v,n,B['closed'][nm].astype(float),near)
        if near is not None: o=smooth(v,n,f,o,4,near); q=smooth(v,n,f,q,4,near)
        if nm=='front':
            # the foot of the label's cut edge touches the disc, so the bake finds it black: give it a contact shadow instead
            low=o[:,0]*3.5449<.5; hi=np.where(~low)[0]
            for i in np.where(low)[0]: j=hi[((v[hi]-v[i])**2).sum(1).argmin()]; o[i]=.62*o[j]; q[i]=.62*q[j]
        put(nm,T[nm],o,ratio(q,o))
    for nm in ('back','bandL'):
        v,n,uv,f=T[nm]; o,_=round_mean(v,n,B['base'][nm].astype(float)); q,_=round_mean(v,n,B['closed'][nm].astype(float)); put(nm,T[nm],o,ratio(q,o))
    # the base: outside is round, inside is not (pouches), so there average only a little way along the wall
    v,n,uv,f=T['base']; nth=NB; ns=len(v)//nth; inner=np.zeros(ns,bool); q0=v[:ns]; r0=np.hypot(q0[:,0],q0[:,2]); inner[np.argmax((q0[:,1]>19.2)&(r0<32.5)):]=True; inner=np.tile(inner,nth)
    def base_clean(T9):
        o,_=round_mean(v,n,T9); L=spin(T9,azim(v)).reshape(nth,ns,9); g=np.exp(-.5*(np.minimum(np.arange(nth),nth-np.arange(nth))/3.)**2); g/=g.sum(); L=np.fft.irfft(np.fft.rfft(L,axis=0)*np.fft.rfft(g)[:,None,None],nth,axis=0); return np.where(inner[:,None],spin(L.reshape(-1,9),-azim(v)),o)
    o=base_clean(B['base']['base'].astype(float)); fu=base_clean(B['full']['base'].astype(float)); cl=base_clean(B['closed']['base'].astype(float)); put('base',T['base'],o,ratio(cl,o),ratio(fu,o))
    pm=PT.merge(ps); v,n,uv,f=pm; o=cloth(n,uv,smooth(v,n,f,B['base']['pile'].astype(float),3),len(ps)); fu=cloth(n,uv,smooth(v,n,f,B['full']['pile'].astype(float),3),len(ps)); put('pile',pm,o,None,ratio(fu,o))
    hp=PT.hero(1); v,n,uv,f=hp; o=cloth(n,uv,smooth(v,n,f,B['hero']['hero'].astype(float),4),1); H=PL.Shape('hero'); ii=np.unique(np.r_[0:len(H.x):2,len(H.x)-1]); jj=np.unique(np.r_[0:len(H.y):2,len(H.y)-1]); hv,hn,hu,hf=PT.hero(2); fu=cloth(hn,hu,smooth(hv,hn,hf,B['full']['hero'].astype(float),4),1); R=h['R']
    # the in-tin bake is in the tin's frame; only its brightness is kept, so the frame does not matter
    k=len(ii)*len(jj); g=fu[:,0].reshape(2,len(ii),len(jj)); full=np.stack([np.array([np.interp(H.x,H.x[ii],a[:,c]) for c in range(len(jj))]).T for a in g]); full=np.stack([np.array([np.interp(H.y,H.y[jj],row) for row in a]) for a in full]).reshape(-1); put('pouch',hp,o,None,np.clip(full/np.maximum(o[:,0],.02),0,1.25))
    # shut, the side label is one piece: bring its two halves together on the tear line
    for nm,y in (('bandT',out['bandT']['v'][:,1].min()),('bandL',out['bandL']['v'][:,1].max())):
        p=out[nm]; e=np.abs(p['v'][:,1]-y)<1e-4; v,n,uv=[p[k].astype(float).copy() for k in ('v','n','uv')]; r=np.hypot(v[e,0],v[e,2]); q=34.9065/34.907417 if nm=='bandT' else 34.9065/34.9056
        v[e,0]*=q; v[e,2]*=q; v[e,1]=12.3; uv[e,1]=8.8/18; nr=np.hypot(n[e,0],n[e,2]); n[e,1]=-.0744*nr; p['v'],p['n'],p['uv']=v,n/np.linalg.norm(n,axis=1,keepdims=True),uv
    js={}; blob=[]; off=0
    for nm,p in out.items():
        # hand over in a basis whose pole is the tin's own axis; round parts measure from each point's own direction, so what repeats round the tin repeats in the file
        rnd=nm not in('pile','pouch'); c,vv,M=to_poly(spin(p['T'],azim(p['v'])) if rnd else p['T'])
        Q=np.c_[c,vv[:,1]/.488603,vv[:,0]/.488603,vv[:,2]/.488603,M[:,1,1]/.630784,M[:,0,1]/.546274,M[:,1,2]/.546274,(M[:,0,0]-M[:,2,2])/(2*.546274),M[:,0,2]/.546274]
        if rnd:
            keep=np.zeros(len(Q),bool)
            if nm in('lid','disc'): keep=seam(p['v'])<24
            if nm=='base': keep=inner.copy()
            for q in (3,6,8): Q[~keep,q]=0
        p['T']=Q
        e=dict(verts=len(p['v']),tris=len(p['f']))
        for key,arr,ty in (('v',p['v'],np.float32),('n',p['n'],np.float32),('uv',p['uv'] if p['uv'] is not None else np.zeros((len(p['v']),2)),np.float32),('T',p['T'],np.float32),('k',np.c_[p['k'],p['k2']],np.float32),('f',p['f'],np.uint32)): b=np.ascontiguousarray(arr,ty).tobytes(); e[key]=off; off+=len(b); blob.append(b)
        js[nm]=e; print(nm.ljust(6),e['verts'],e['tris'],'light %.3f..%.3f'%(p['T'][:,0].min()*3.5449,p['T'][:,0].max()*3.5449),'closed %.2f..%.2f'%(p['k'].min(),p['k'].max()),'with the lifted pouch in %.2f'%p['k2'].min())
    js['_pouch']=dict(R=h['R'].tolist(),t=h['t'].tolist()); open(P+'tin.raw','wb').write(b''.join(blob)); json.dump(js,open(P+'tin.json','w')); print('raw MB',round(off/1e6,1))
