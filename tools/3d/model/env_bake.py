"""The surroundings, blurred the way each finish blurs them, plus their soft light as nine numbers."""
import os, numpy as np, json, base64
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work',''); d=np.load(P+'bake_env.npz'); D=d['dirs'].reshape(-1,3); room=np.minimum(d['room'],60).reshape(-1,3); paper=d['paper'].mean(-1).reshape(-1); H,W=d['paper'].shape[:2]
th=(np.arange(H)+.5)/H*np.pi; dw=np.repeat(np.sin(th)*(np.pi/H)*(2*np.pi/W),W); print('sphere',dw.sum()/(4*np.pi))
Y=lambda n:np.stack([np.full(len(n),.282095),.488603*n[:,1],.488603*n[:,2],.488603*n[:,0],1.092548*n[:,0]*n[:,1],1.092548*n[:,1]*n[:,2],.315392*(3*n[:,2]**2-1),1.092548*n[:,0]*n[:,2],.546274*(n[:,0]**2-n[:,1]**2)],-1)
y=Y(D)*dw[:,None]; shr=y.T@room; shp=y.T@paper
w,h=48,24; ph=(np.arange(w)+.5)/w*2*np.pi-np.pi; t=(np.arange(h)+.5)/h*np.pi; O=np.array([[np.sin(a)*np.sin(b),np.cos(a),-np.sin(a)*np.cos(b)] for a in t for b in ph])
rows=[]
for r in (.24,.34,.60):
    a=r*r; c=O@D.T; hd=np.sqrt(np.clip((1+c)/2,0,1)); g=a*a/(np.pi*(hd*hd*(a*a-1)+1)**2); k=g*np.clip(c,0,1)*dw; k/=k.sum(1,keepdims=True); rows.append(np.c_[k@room,k@paper])
A=np.concatenate(rows).reshape(3*h,w,4).astype(np.float16); json.dump(dict(w=w,h=h,rough=[.24,.34,.60],sh_room=np.round(shr,5).tolist(),sh_paper=np.round(shp,5).tolist(),data=base64.b64encode(A.tobytes()).decode()),open(P+'env.json','w')); print('env',A.shape,'max',A.max((0,1)),'mean',A.mean((0,1)).round(3),'flat light room',(shr[0]*.282095).round(3),'paper',(shp[0]*.282095).round(3))
