"""Two small repeating textures. cloth: the pouch's nonwoven fabric, drawn fibre by fibre (12 mm tile).
peel: the faint unevenness of film, varnish and moulded plastic (12 mm tile). Red/green = slope, blue = shade or height."""
import os, numpy as np, time
from PIL import Image
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work',''); N=512; MM=12.; px=N/MM; rng=np.random.default_rng(5); t0=time.time()
fx=np.fft.fftfreq(N)*N/MM; FX,FY=np.meshgrid(fx,fx); FR=np.hypot(FX,FY)
def band(lo,hi,seed,slope=0):
    r=np.random.default_rng(seed).normal(size=(N,N)); H=np.exp(-(FR/hi)**4)*(1-np.exp(-(FR/lo)**4))*np.where(FR>0,FR,1)**-slope; g=np.fft.ifft2(np.fft.fft2(r)*H).real; return g/g.std()
def blur(a,s): return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*(np.pi*FR*s)**2)).real
def slopes(h): return -(np.roll(h,-1,1)-np.roll(h,1,1))/2*px,-(np.roll(h,-1,0)-np.roll(h,1,0))/2*px     # h in mm
def pack(sx,sy,b,smax,name,q):
    im=np.stack([sx/smax*.5+.5,-sy/smax*.5+.5,b],-1); print(name,'slope rms %.3f'%np.sqrt((sx**2+sy**2).mean()),'clipped %.2f%%'%(100*np.mean(np.maximum(abs(sx),abs(sy))>smax))); Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8)).save(P+''+name+'.png'); return im
# ---- cloth: 20-micron fibres laid at random with a lean along the web, in bundles, over a bed of older ones
H=np.zeros((N,N)); acc=np.zeros((N,N)); layers=26
for L in range(layers):
    n=330; x=rng.uniform(0,N,n); y=rng.uniform(0,N,n); a=rng.normal(0,.62,n)+np.where(rng.random(n)<.24,np.pi/2,0); k=rng.normal(0,.0045,n); ln=rng.uniform(80,420,n); wmax=int(ln.max()); h=rng.uniform(.55,1,n); lay=np.zeros(N*N)
    for s in range(0,wmax):
        on=s<ln; a=a+k; x=x+np.cos(a); y=y+np.sin(a); xf,yf=np.floor(x).astype(int),np.floor(y).astype(int); u,v=x-xf,y-yf
        for dx,dy,w in ((0,0,(1-u)*(1-v)),(1,0,u*(1-v)),(0,1,(1-u)*v),(1,1,u*v)): lay+=np.bincount((((yf+dy)%N)*N+(xf+dx)%N)[on],(w*h)[on],N*N)
    lay=np.minimum(blur(lay.reshape(N,N),.012),1.2); H=np.maximum(H*.93,lay*(.6+.4*(L+1)/layers)); acc+=lay
clump=band(.25,1.1,3); H=H*.020+clump*.0016+band(1.1,3.2,8)*.0034          # fibres, cloudy clumping, small puckers; millimetres
bond=0; H=blur(H,.014); sx,sy=slopes(H); shade=np.clip(.82+.10*(blur(H,.03)-blur(H,.25))/.012+.007*clump,0,1); c=pack(sx,sy,shade,.9,'cloth',90)
# ---- peel: varnish orange-peel about 0.4 mm across, on a slow swell
p=band(.9,3.4,21,.3)*.0052+band(.15,.6,22)*.0040; sx,sy=slopes(p); d=pack(sx,sy,.5+.16*band(3,14,23),.12,'peel',90)
print('T',round(time.time()-t0,1))
# look at the cloth under a raking light
L=np.array([-.55,.45,.70]); L/=np.linalg.norm(L); sx,sy=(c[...,0]-.5)*1.8,-(c[...,1]-.5)*1.8; n=np.stack([sx,-sy*-1,np.ones_like(sx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); im=np.clip((n@L)*1.15,0,1)*c[...,2]; o=np.tile(im,(1,2)); Image.fromarray((np.clip(o,0,1)**(1/2.2)*255).astype(np.uint8)).save(P+'look/cloth.png')
