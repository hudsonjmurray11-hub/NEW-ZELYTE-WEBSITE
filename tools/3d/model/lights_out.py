import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bl import *
import json
st=json.load(open(P+'studio.json')); clear(); out=[]
x=np.linspace(0,1,201); X,Y=np.meshgrid(x,x); r=np.hypot(X-.5,Y-.5); t=np.clip(r/.72,0,1); s=t*t*(3-2*t); hot=.35; prof=(1+hot)*(1-s)+(1-hot)*s
for k,v in st.items():
    o=softbox(k,**v); bpy.context.view_layer.update(); M=o.matrix_world; c=M.translation; u=(M.to_3x3()@Vector((1,0,0)))*v['w']/2; w=(M.to_3x3()@Vector((0,1,0)))*v['h']/2; n=M.to_3x3()@Vector((0,0,1)); out.append(dict(name=k,c=[round(a,3) for a in c],u=[round(a,3) for a in u],v=[round(a,3) for a in w],n=[round(a,5) for a in n],rgb=[round(v['L']*a,4) for a in v['col']],mean=round(float(prof.mean()),4)))
    print('LIGHT',out[-1])
json.dump(out,open(P+'lights.json','w'))
