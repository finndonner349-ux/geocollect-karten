import {unpackPoints,type GeoPoint} from './compactGeo';
import {BREMEN_BOUNDS} from './regionalPacks';
import type {VisualPack,VisualKind} from '../scripts/visual-map';
export type Region=GeoPoint&{latitudeDelta:number;longitudeDelta:number};
export type VisualFeature={kind:VisualKind;points:GeoPoint[];name?:string};
// Hard limits on rendering only: the collection and area databases remain exact.
export function visualBudget(span:number){return span>.4?{features:100,points:1800}:span>.10?{features:220,points:3500}:span>.025?{features:400,points:6000}:{features:700,points:9500};}
export function reducePoints(points:GeoPoint[],limit:number):GeoPoint[]{
 if(points.length<=limit)return points;
 return Array.from({length:limit},(_,i)=>points[Math.floor(i*(points.length-1)/(limit-1))]);
}
// The output budget alone is not enough: a wide view previously scanned every
// reference in the whole regional pack before discarding nearly all features.
// Sample spatial buckets and references BEFORE decoding or sorting any geometry.
// This affects the picture only, not the precise H3/safety catalogue.
export function visualCandidates(pack:VisualPack,s:number,w:number,n:number,e:number,bs:number,bw:number,bn:number,be:number,span:number){
 const y0=Math.floor(Math.max(s,bs-.01)/.01),y1=Math.floor(Math.min(n,bn+.01)/.01),x0=Math.floor(Math.max(w,bw-.01)/.01),x1=Math.floor(Math.min(e,be+.01)/.01);
 const ny=y1-y0+1,nx=x1-x0+1,ids=new Set<number>();
 if(ny<=0||nx<=0||![ny,nx,span].every(Number.isFinite))return ids;
 const limit=span>.1?256:512,refLimit=span>.1?8192:16384;
 // A deterministic, evenly spaced sample of the visible bucket rectangle.
 let sy=Math.min(ny,Math.max(1,Math.floor(Math.sqrt(limit*ny/nx))));
 let sx=Math.min(nx,Math.max(1,Math.floor(limit/sy)));
 sy=Math.min(ny,Math.max(1,Math.floor(limit/sx)));
 const perBucket=Math.max(1,Math.min(span>.1?256:4096,Math.floor(refLimit/(sy*sx))));
 for(let yi=0;yi<sy;yi++)for(let xi=0;xi<sx;xi++){
  const y=y0+Math.floor((yi+.5)*ny/sy),x=x0+Math.floor((xi+.5)*nx/sx),bucket=pack.buckets[`${y}:${x}`]??[];
  const count=Math.min(bucket.length,perBucket);
  for(let i=0;i<count;i++)ids.add(bucket[Math.floor((i+.5)*bucket.length/count)]);
 }
 if(!ids.size){const count=Math.min(2048,pack.features.length);for(let i=0;i<count;i++)ids.add(Math.floor((i+.5)*pack.features.length/count));}
 return ids;
}
export function visualFeatures(pack:VisualPack,r:Region,hd:boolean):VisualFeature[]{
 const s=r.latitude-r.latitudeDelta*.65,n=r.latitude+r.latitudeDelta*.65,w=r.longitude-r.longitudeDelta*.65,e=r.longitude+r.longitudeDelta*.65;
 const [bs,bw,bn,be]=pack.bounds??BREMEN_BOUNDS;
 if(n<bs-.01||s>bn+.01||e<bw-.01||w>be+.01)return [];
 const ids=visualCandidates(pack,s,w,n,e,bs,bw,bn,be,Math.max(r.longitudeDelta,r.latitudeDelta*.6));
 const span=Math.max(r.longitudeDelta,r.latitudeDelta*.6),budget=visualBudget(span);
 const priority:VisualKind[]=['water','major','green','river','road','path','rail','building'];
 const kinds=new Map<VisualKind,number[]>();
 for(const id of ids){const f=pack.features[id];if(!f)continue;const [kind,,a,b,c,d]=f;if(c<s||a>n||d<w||b>e)continue;
 if(kind==='building'&&(!hd||span>.012))continue;
 if(span>.025&&['building','path','rail'].includes(kind))continue;
 if(span>.10&&kind==='road')continue;
 if(span>.40&&!['water','major','green'].includes(kind))continue;
 (kinds.get(kind)??(kinds.set(kind,[]),kinds.get(kind)!)).push(id);
 }
 // Distribute the budget across visible feature types instead of exhausting it on buildings.
 const out:VisualFeature[]=[];let remaining=budget.points;
 const active=priority.filter(k=>kinds.has(k));const perKind=Math.max(1,Math.floor(budget.features/Math.max(1,active.length)));
 for(const kind of active){const list=kinds.get(kind)!;const count=Math.min(list.length,perKind);const maxPoints=Math.max(4,Math.min(span>.025?64:200,Math.floor(budget.points/Math.max(1,active.length)/count)));
 for(let i=0;i<count&&remaining>=4;i++){const f=pack.features[list[Math.floor(i*list.length/count)]];const pts=reducePoints(unpackPoints(f[1]),Math.min(maxPoints,remaining));if(pts.length<2)continue;out.push({kind,points:pts,name:f[6]});remaining-=pts.length;}
 }
 return out;
}
export function clampRegion(r:Region):Region{return {latitude:Math.max(-80,Math.min(80,r.latitude)),longitude:Math.max(-180,Math.min(180,r.longitude)),latitudeDelta:Math.max(.0005,Math.min(160,r.latitudeDelta)),longitudeDelta:Math.max(.0005,Math.min(360,r.longitudeDelta))};}
export function fitRegion(points:GeoPoint[],fallback:Region):Region{if(!points.length)return fallback;let s=90,w=180,n=-90,e=-180;for(const p of points){s=Math.min(s,p.latitude);w=Math.min(w,p.longitude);n=Math.max(n,p.latitude);e=Math.max(e,p.longitude);}return clampRegion({latitude:(s+n)/2,longitude:(w+e)/2,latitudeDelta:Math.max(.004,(n-s)*1.7),longitudeDelta:Math.max(.004,(e-w)*1.7)});}
