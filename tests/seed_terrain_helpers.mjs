import {realmPanorama} from '../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js';
import {realmRelief} from '../addons/hakkai/BehaviorPack/scripts/terrain_features.js';
import {createLandscapeField} from '../addons/hakkai/BehaviorPack/scripts/landscape_regions.js';
import {valleyProfile} from '../addons/hakkai/BehaviorPack/scripts/terrain_valleys.js';
import {extraBiomeAt,grandBiomeAt,wildBiomeAt,grandRelief,vistaBiomeAt,vistaRelief,vistaGuard} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
import {createWorldShape} from '../addons/hakkai/BehaviorPack/scripts/realm_world_shape.js';
export function seedFunctions(seed,places=[]){
 let sh=2166136261;for(const c of String(seed))sh=Math.imul(sh^c.charCodeAt(0),16777619)>>>0;
 const hash=(x,z,r,salt=0)=>{let h=(sh^Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca6b)^Math.imul(r+1,0xc2b2ae35)^salt)>>>0;h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;return ((h^(h>>>16))>>>0)/4294967295;};
 const noise=(x,z,scale,r,salt)=>{const fx=x/scale,fz=z/scale,x0=Math.floor(fx),z0=Math.floor(fz),s=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t,tx=s(fx-x0),tz=s(fz-z0);return lerp(lerp(hash(x0,z0,r,salt)*2-1,hash(x0+1,z0,r,salt)*2-1,tx),lerp(hash(x0,z0+1,r,salt)*2-1,hash(x0+1,z0+1,r,salt)*2-1,tx),tz);};
 const vistaOpen=vistaGuard(places),landscape=createLandscapeField(hash,noise),base=[88,87,85,91,88,76,94,84];
 const raw=(r,x,z)=>{let h=noise(x+19*r,z-41*r,390,r,11)*17+noise(x+17*r,z-23*r,142,r,13)*13+noise(x-31*r,z+13*r,49,r,23)*8+noise(x+7*r,z-5*r,17,r,37)*3+realmRelief(r,x,z,noise)+landscape.sample(r,x,z)-valleyProfile(r,x,z,noise).depth;
  const extra=r===7&&noise(x,z,190,7,1181)>.22?undefined:vistaBiomeAt(r,x,z,noise,vistaOpen)??grandBiomeAt(r,x,z,noise)??wildBiomeAt(r,x,z,noise)??extraBiomeAt(r,x,z,noise);if(extra)h+=extra.weight*(1.5+noise(x,z,120,r,1637)*2);if(extra?.vista)h+=extra.weight*vistaRelief(extra.profile.relief,r,x,z,noise);else if(extra?.grand)h+=extra.weight*grandRelief(extra.profile.relief,r,x,z,noise,h);if(r===5)h=h*.62+noise(x,z,33,r,47)*7;h+=realmPanorama(r,x,z,noise);return Math.round(Math.max(48,Math.min(145,base[r]+h)));};
 // Same final steps as seeded_worlds: water systems, gates and relics, roads.
 const shape=createWorldShape({noise,hash,places,raw:(r,x,z)=>raw(r,x,z)});
 const height=(r,x,z)=>shape.finish(r,x,z,raw);
 return {hash,noise,height,raw,shape};
}
