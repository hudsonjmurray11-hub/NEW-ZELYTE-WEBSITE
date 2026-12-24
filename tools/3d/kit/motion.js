import * as T from 'three';
const clamp=n=>Math.min(1,Math.max(0,n));
const ease=(a,b,p)=>{const t=clamp((p-a)/(b-a));return t*t*(3-2*t)};
const mix=T.MathUtils.lerp,rad=T.MathUtils.degToRad;

// Sample each clip at absolute time. This stays deterministic when the user scrolls backwards.
export function bindTin(result,id){
 const group=result.scene;
 group.scale.setScalar(1000);
 const by=name=>group.getObjectByName(name);
 function make(name,target){
  const clip=T.AnimationClip.findByName(result.animations,name);
  const channels=clip.tracks.map(t=>[target[t.name.split('.').pop()],t.createInterpolant()]);
  return fraction=>{for(const [dest,curve] of channels)dest.fromArray(curve.evaluate(clamp(fraction)*clip.duration))};
 }
 const lid=by('Lid'),hero=by('Hero_Pouch'),base=by('Base'),fill=by('Pouches');
 const cap=make('Open_Lid',lid),lift=make('Lift_Pouch',hero);
 function setParts(lidFraction,pouchFraction){
  cap(lidFraction);lift(pouchFraction);
  base.visible=lid.visible=true;
  fill.position.y=base.position.y=0;
  for(const obj of fill.children)obj.visible=true;
 }
 return {id,group,lid,hero,base,fill,setParts};
}

// Framing in mm, rotations in degrees. One continuous shot from front label to single pouch.
export function poseTin(active,pose,assembly,p){
 const tip=ease(0,.43,p),open=ease(.19,.54,p),lift=ease(.54,.84,p),closeup=ease(.71,1,p);
 active.setParts(open,lift);
 const {lid,fill,hero,base}=active;
 const leave=ease(.68,.93,p);
 lid.position.y+=.09*leave;
 fill.position.y=base.position.y=-.085*leave;
 hero.position.y+=.085*leave;
 base.visible=lid.visible=leave<1;
 for(const obj of fill.children)obj.visible=obj===hero||leave<1;
 const pitch=mix(mix(55,31,tip),58,closeup);
 pose.rotation.set(rad(pitch),rad(mix(-41,-10,tip)*(1-closeup)),rad(37*(1-tip)),'ZXY');
 assembly.position.set(4*open*(1-lift),-mix(12.5,42.7,open)+.7*lift,-4*lift);
 return mix(88+43*open,39,closeup);
}
