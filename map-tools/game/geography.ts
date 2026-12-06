// Bremen pilot. OSM is a data source, not a guarantee of legal access.
import { cellToBoundary, cellToChildren, cellToParent, latLngToCell, gridDisk, cellToLatLng } from 'h3-js';
import {inside,checkPathAccess,isPublicPath,isClosedPath,isBridge,isGradeSeparated,type AccessGeometry} from './pathAccess';
export {isPublicPath} from './pathAccess';
import {BREMEN_BOUNDS,within,type PackBounds} from './regionalPacks';
import {inCoverage} from './mapCoverage';
export {inside} from './pathAccess';
export type Point={latitude:number;longitude:number};
type Tags=Record<string,string>;
type OSMPoint={lat:number;lon:number};
export type Element={type:string;id:number;tags?:Tags;geometry?:OSMPoint[];members?:{role:string;geometry?:OSMPoint[]}[];lat?:number;lon?:number};
type Segment=[Point,Point];
type Ring=Point[];
export type Tile=AccessGeometry & {offline?:boolean;key:string; fetchedAt:number; urban:string[]; eligible:string[]};
export const MAX_AGE=7*24*60*60*1000;
export const OFFLINE_MAX_AGE=30*24*60*60*1000;
export const inPilot=(p:Point)=>inCoverage(p);
const fine=(p:Point)=>latLngToCell(p.latitude,p.longitude,11);
export const tileKey=(p:Point)=>cellToParent(fine(p),9);
const parent=(p:Point)=>cellToParent(fine(p),10);
const toPoint=(p:OSMPoint):Point=>({latitude:p.lat,longitude:p.lon});
const publicValues=new Set(['yes','designated','permissive']);
const denied=(v?:string)=>!!v&&!publicValues.has(v);
const same=(a:Point,b:Point)=>a.latitude===b.latitude&&a.longitude===b.longitude;
function rings(e:Element):Ring[]{
  const lines=(e.type==='relation'?(e.members??[]).filter(m=>m.role==='outer'||m.role==='').map(m=>m.geometry??[]):[e.geometry??[]]).map(g=>g.map(toPoint)).filter(g=>g.length>1);
  const result:Ring[]=[];
  while(lines.length){let r=lines.pop()!;while(!same(r[0],r[r.length-1])){const end=r[r.length-1];const i=lines.findIndex(x=>same(x[0],end)||same(x[x.length-1],end));if(i<0)break;const l=lines.splice(i,1)[0];if(!same(l[0],end))l.reverse();r=r.concat(l.slice(1));}if(r.length>=4&&same(r[0],r[r.length-1]))result.push(r);else if(e.type==='relation'&&r.length>2){ // Conservative bounding rectangle for incomplete relation areas, never linear ways.
    const a=Math.min(...r.map(p=>p.latitude)),b=Math.max(...r.map(p=>p.latitude)),c=Math.min(...r.map(p=>p.longitude)),d=Math.max(...r.map(p=>p.longitude));result.push([{latitude:a,longitude:c},{latitude:a,longitude:d},{latitude:b,longitude:d},{latitude:b,longitude:c},{latitude:a,longitude:c}]);}}
  return result;
}
const urbanArea=(t:Tags)=>['residential','commercial','retail','industrial'].includes(t.landuse)||t.place==='city'||t.place==='town'||t.place==='village';
export const isPublicArea=(e:Element)=>{const t=e.tags??{};return e.type==='way'&&!denied(t.access)&&!denied(t.foot)&&!t['access:conditional']&&!t['foot:conditional']&&(publicValues.has(t.access??'')||publicValues.has(t.foot??''))&&(t.leisure==='park'||t.place==='square'||(t.highway==='pedestrian'&&t.area==='yes'));};
const waterArea=(t:Tags)=>t.natural==='water'||t.water!==undefined||t.waterway==='riverbank'||t.landuse==='reservoir';
const restricted=(t:Tags)=>t.landuse==='military'||t.military!==undefined||t.aeroway==='aerodrome'||t.aeroway==='runway'||t.aeroway==='apron'||t.aeroway==='taxiway'||t.leisure==='nature_reserve'||(t.boundary==='protected_area'&&t.protect_class!=='5')||(t.leisure==='garden'&&!publicValues.has(t.access??'')&&!publicValues.has(t.foot??''))||(t.highway===undefined&&(denied(t.access)||denied(t.foot)||t['access:conditional']||t.locked==='yes'));
const groundRail=(t:Tags)=>['rail','light_rail','narrow_gauge','subway','monorail','funicular'].includes(t.railway??'')&&!isBridge(t)&&!(t.tunnel&&t.tunnel!=='no');
export function buildTile(key:string,elements:Element[],fetchedAt=Date.now(),coverage:PackBounds=BREMEN_BOUNDS):Tile{
  const urbanRings:Ring[]=[], excluded:Ring[]=[], railAreas:Ring[]=[],waterAreas:Ring[]=[],publicAreas:Ring[]=[], paths:Segment[]=[], blockedPaths:Segment[]=[], bridgePaths:Segment[]=[],gradePaths:Segment[]=[],railTracks:Segment[]=[], urban=new Set<string>(),eligible=new Set<string>();
  for(const e of elements){const t=e.tags??{};if(urbanArea(t))urbanRings.push(...rings(e));if(restricted(t))excluded.push(...rings(e));else if(waterArea(t))waterAreas.push(...rings(e));else if(t.landuse==='railway')railAreas.push(...rings(e));if(isPublicArea(e)&&e.geometry&&e.geometry.length>=4&&same(toPoint(e.geometry[0]),toPoint(e.geometry[e.geometry.length-1])))publicAreas.push(...rings(e));}
  for(const e of elements){const t=e.tags??{};if(!e.geometry)continue;const closed=!!t.highway&&isClosedPath(t),rail=groundRail(t);if(!closed&&!rail)continue;const g=e.geometry.map(toPoint);for(let i=1;i<g.length;i++){if(closed)blockedPaths.push([g[i-1],g[i]]);if(rail)railTracks.push([g[i-1],g[i]]);}}
  const context={blockedPaths,publicAreas,excluded,railAreas,waterAreas,railTracks};
  // Classify an entire logical R10 parent as urban if any child center or vertex intersects built-up land.
  for(const id of cellToChildren(key,10)){const children=cellToChildren(id,11);if(children.some(c=>{const b=cellToBoundary(c);const center={latitude:b.reduce((s,p)=>s+p[0],0)/b.length,longitude:b.reduce((s,p)=>s+p[1],0)/b.length};return [center,...b.map(([latitude,longitude])=>({latitude,longitude}))].some(p=>urbanRings.some(r=>inside(p,r)));}))urban.add(id);}
  const [south,west,north,east]=tileBounds(key);
  for(const e of elements){if(!isPublicPath(e.tags??{})||!e.geometry)continue;const tags=e.tags??{};const g=e.geometry.map(toPoint);for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i];const seg:Segment=[a,b];const bridge=isBridge(tags),grade=isGradeSeparated(tags);const test={...context,paths:[seg],bridgePaths:bridge?[seg]:[],gradePaths:grade?[seg]:[]};if(Math.max(a.latitude,b.latitude)<south||Math.min(a.latitude,b.latitude)>north||Math.max(a.longitude,b.longitude)<west||Math.min(a.longitude,b.longitude)>east)continue;const len=Math.hypot((a.latitude-b.latitude)*111000,(a.longitude-b.longitude)*111000*Math.cos(a.latitude*Math.PI/180));if(len>20000)continue;const n=Math.max(1,Math.ceil(len/5));let relevant=false;for(let j=0;j<=n;j++){const p={latitude:a.latitude+(b.latitude-a.latitude)*j/n,longitude:a.longitude+(b.longitude-a.longitude)*j/n};if(p.latitude<south||p.latitude>north||p.longitude<west||p.longitude>east||!within(p,coverage)||tileKey(p)!==key||checkPathAccess(p,test).reason!=='eligible')continue;relevant=true;eligible.add(urban.has(parent(p))?fine(p):parent(p));}if(relevant){paths.push(seg);if(bridge)bridgePaths.push(seg);if(grade)gradePaths.push(seg);}}}
  // Only explicitly accessible mapped park/plaza polygons, not entire forests.
  for(const id of cellToChildren(key,10))for(const child of cellToChildren(id,11)){
    const b=cellToBoundary(child),p={latitude:b.reduce((s,v)=>s+v[0],0)/b.length,longitude:b.reduce((s,v)=>s+v[1],0)/b.length};
    if(within(p,coverage)&&publicAreas.some(r=>inside(p,r))&&checkPathAccess(p,{...context,paths:[]}).reason==='eligible')eligible.add(urban.has(id)?child:id);
  }
  return {key,fetchedAt,urban:[...urban],eligible:[...eligible],paths,blockedPaths,publicAreas,excluded,railAreas,waterAreas,railTracks,bridgePaths,gradePaths};
}
export function isFresh(tile:Tile|undefined,now=Date.now()):tile is Tile{return !!tile&&now>=tile.fetchedAt&&now-tile.fetchedAt<(tile.offline?OFFLINE_MAX_AGE:tile.eligible.length?MAX_AGE:120_000);}
export type CellCheck={id:string|null;reason:'outside'|'loading'|'unmapped'|'blocked'|'offpath'|'eligible';distanceM?:number;limitM?:number};
export function checkCell(p:Point,tile:Tile|undefined,now=Date.now(),accuracy?:number|null):CellCheck{
 if(!inPilot(p))return {id:null,reason:'outside'};
 if(!isFresh(tile,now)||tile.key!==tileKey(p))return {id:null,reason:'loading'};
 const id=tile.urban.includes(parent(p))?fine(p):parent(p);
 if(!tile.eligible.includes(id))return {id:null,reason:'unmapped'};
 const access=checkPathAccess(p,tile,accuracy);
 return {id:access.reason==='eligible'?id:null,reason:access.reason,distanceM:Number.isFinite(access.distance)?access.distance:undefined,limitM:access.limit};
}
export function resolveCell(p:Point,tile:Tile|undefined,now=Date.now(),accuracy?:number|null):string|null{return checkCell(p,tile,now,accuracy).id;}
export function tileBounds(key:string):[number,number,number,number]{
  const pts=cellToChildren(key,10).flatMap(c=>cellToChildren(c,11).flatMap(i=>cellToBoundary(i)));const pad=.003;
  return [Math.min(...pts.map(p=>p[0]))-pad,Math.min(...pts.map(p=>p[1]))-pad,Math.max(...pts.map(p=>p[0]))+pad,Math.max(...pts.map(p=>p[1]))+pad];
}
export function tileQuery(key:string){
  const bbox=tileBounds(key).join(',');
  return `[out:json][timeout:35][bbox:${bbox}];(way[highway~"^(footway|pedestrian|living_street|residential|steps|path|track|cycleway|service|unclassified|tertiary|secondary|primary)$"];way[leisure=park];wr[leisure=garden];way[place=square];wr[landuse~"^(residential|commercial|retail|industrial|military|railway|reservoir)$"];wr[natural=water];wr[water];wr[waterway=riverbank];wr[aeroway~"^(aerodrome|runway|apron|taxiway)$"];wr[military];wr[boundary=protected_area];wr[leisure=nature_reserve];wr[access~"^(private|no|customers|permit)$"];wr[foot~"^(private|no|customers|permit)$"];);out geom;`;
}

// Use a forgiving viewport threshold for tall Android maps. Only request a few tiles at a time.
export type ViewRegion=Point&{latitudeDelta:number;longitudeDelta:number};
export function viewTileKeys(r:ViewRegion):string[]{
  if(!inPilot(r)||r.latitudeDelta>0.065||r.longitudeDelta>0.045||r.latitudeDelta<=0||r.longitudeDelta<=0)return [];
  const center=tileKey(r);
  return gridDisk(center,4).filter(id=>{
    if(id===center)return true;
    const b=cellToBoundary(id);return Math.max(...b.map(p=>p[0]))>=r.latitude-r.latitudeDelta*.55&&Math.min(...b.map(p=>p[0]))<=r.latitude+r.latitudeDelta*.55&&Math.max(...b.map(p=>p[1]))>=r.longitude-r.longitudeDelta*.55&&Math.min(...b.map(p=>p[1]))<=r.longitude+r.longitudeDelta*.55;
  }).sort((a,b)=>{if(a===center)return -1;if(b===center)return 1;const d=(id:string)=>{const [lat,lon]=cellToLatLng(id);return Math.hypot(lat-r.latitude,(lon-r.longitude)*Math.cos(r.latitude*Math.PI/180));};return d(a)-d(b);}).slice(0,7);
}
// The fine preview is explicitly unverified; it cannot be used by resolveCell or rewards.
export function diagnosticIds(r:ViewRegion, keys:string[]=viewTileKeys(r)):string[]{
  return keys.flatMap(key=>cellToChildren(key,11)).filter(id=>{const [lat,lon]=cellToLatLng(id);return Math.abs(lat-r.latitude)<=r.latitudeDelta*.65+.0005&&Math.abs(lon-r.longitude)<=r.longitudeDelta*.65+.0005;});
}
