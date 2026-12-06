import {packPoints,type GeoPoint} from '../game/compactGeo';
import {BREMEN_BOUNDS,type PackBounds} from '../game/regionalPacks';
export type VisualKind='water'|'green'|'building'|'major'|'road'|'path'|'river'|'rail';
export type Feature=[VisualKind,string,number,number,number,number,string?];
export type VisualPack={bounds?:PackBounds;version:1;generatedAt:number;source:string;features:Feature[];includesBuildings?:boolean;buckets:Record<string,number[]>};
export const STEP=.01;
function kind(t:Record<string,string>):VisualKind|undefined{
 if(t.building&&t.building!=='no')return 'building';
 if(t.natural==='water'||t.water||t.waterway==='riverbank'||t.landuse==='reservoir')return 'water';
 if(['wood','scrub','grassland'].includes(t.natural)||['forest','grass','meadow','recreation_ground'].includes(t.landuse)||['park','garden','pitch'].includes(t.leisure))return 'green';
 if(t.waterway&&['river','stream','canal','ditch'].includes(t.waterway))return 'river';
 if(t.railway==='rail')return 'rail';
 if(['motorway','trunk','primary','secondary','tertiary','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'].includes(t.highway))return 'major';
 if(['residential','living_street','unclassified','service','pedestrian'].includes(t.highway))return 'road';
 if(['footway','path','cycleway','track','steps'].includes(t.highway))return 'path';
}
const isArea=(k:VisualKind)=>['water','green','building'].includes(k);
// Visual geometry only: drop exactly repeated points and points very close to the last kept point.
// Safety paths and exclusion rings are kept separately at original precision.
function simplify(p:GeoPoint[],threshold:number){const out=[p[0]];for(let i=1;i<p.length-1;i++){const a=out[out.length-1],b=p[i];if(Math.hypot(a.latitude-b.latitude,(a.longitude-b.longitude)*.6)>=threshold)out.push(b);}out.push(p[p.length-1]);return out;}
export function buildVisualMap(nodes:Map<number,{lat:number;lon:number}>,ways:Map<number,{tags:Record<string,string>;refs:number[]}>,generatedAt:number,includeBuildings=true,coverage:PackBounds=BREMEN_BOUNDS):VisualPack{
 const [bs,bw,bn,be]=coverage;
 const features:Feature[]=[],buckets:Record<string,number[]>={};
 for(const way of ways.values()){
  const k=kind(way.tags??{});if(!k||(k==='building'&&!includeBuildings)||!Array.isArray(way.refs))continue;
  const raw=way.refs.map(id=>nodes.get(id));if(raw.length<2||raw.some(p=>!p))continue;
  const p=raw.map(v=>({latitude:v!.lat,longitude:v!.lon}));
  if(isArea(k)&&(p.length<4||p[0].latitude!==p.at(-1)!.latitude||p[0].longitude!==p.at(-1)!.longitude))continue;
  const simple=simplify(p,k==='building'?0.000003:0.000008);if(isArea(k)&&simple.length<4)continue;
  let s=90,w=180,n=-90,e=-180;for(const q of simple){s=Math.min(s,q.latitude);w=Math.min(w,q.longitude);n=Math.max(n,q.latitude);e=Math.max(e,q.longitude);}
  if(n<bs||s>bn||e<bw||w>be)continue;
  const feature:Feature=[k,packPoints(simple),s,w,n,e];if((k==='road'||k==='major')&&typeof way.tags.name==='string')feature.push(way.tags.name.slice(0,100));const id=features.push(feature)-1;
  for(let y=Math.floor(Math.max(s,bs-.01)/STEP);y<=Math.floor(Math.min(n,bn+.01)/STEP);y++)for(let x=Math.floor(Math.max(w,bw-.01)/STEP);x<=Math.floor(Math.min(e,be+.01)/STEP);x++)(buckets[`${y}:${x}`]??=[]).push(id);
 }
 return {version:1,generatedAt,source:'© OpenStreetMap contributors / Geofabrik · ODbL 1.0',features,includesBuildings:includeBuildings,bounds:coverage,buckets};
}
