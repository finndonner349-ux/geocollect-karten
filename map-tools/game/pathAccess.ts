// Bounded allowance for GPS uncertainty; never unlock a cell or snap the player to another cell.
type Point={latitude:number;longitude:number};
type Segment=[Point,Point];
type Ring=Point[];
export function inside(p:Point,ring:Ring){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a.latitude>p.latitude)!==(b.latitude>p.latitude)&&p.longitude<(b.longitude-a.longitude)*(p.latitude-a.latitude)/(b.latitude-a.latitude)+a.longitude)hit=!hit;}return hit;}
export function distanceTo(p:Point,[a,b]:Segment){const k=111000, x=Math.cos(p.latitude*Math.PI/180)*k;const ax=(a.longitude-p.longitude)*x,ay=(a.latitude-p.latitude)*k,bx=(b.longitude-p.longitude)*x,by=(b.latitude-p.latitude)*k;const dx=bx-ax,dy=by-ay;const u=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));return Math.hypot(ax+u*dx,ay+u*dy);}
export const BASE_PATH_DISTANCE=12;
export function pathLimit(accuracy:number|null|undefined){
 // At most eight additional metres. Never extend the corridor for bad/unknown accuracy.
 return BASE_PATH_DISTANCE+(typeof accuracy==='number'&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=25?Math.min(8,accuracy/2):0);
}
function ringDistance(p:Point,ring:Ring){let d=Infinity;for(let i=0;i<ring.length;i++)d=Math.min(d,distanceTo(p,[ring[i],ring[(i+1)%ring.length]]));return d;}
// Germany pilot: OSM highway type can imply access even without foot=yes/access=yes.
// This is an eligibility policy, not navigation or a guarantee of current legal access.
type Tags=Record<string,string>;
const yes=(v?:string)=>v==='yes'||v==='designated'||v==='permissive'||v==='official';
const deny=(v?:string)=>!!v&&!yes(v);
const footDefaults=new Set(['footway','pedestrian','living_street','residential','steps','path','track','unclassified','tertiary','service']);
const bikeDefaults=new Set(['cycleway','living_street','residential','path','track','unclassified','tertiary','service']);
const types=new Set([...footDefaults,...bikeDefaults,'primary','secondary','primary_link','secondary_link','tertiary_link']);
const side=(v?:string)=>['yes','both','left','right'].includes(v??'');
const cycle=(v?:string)=>['lane','track','shared_lane','opposite_lane','opposite_track','share_busway'].includes(v??'');
export const isBridge=(t:Tags)=>['yes','viaduct','boardwalk','cantilever','covered','trestle','suspension','arch','beam','truss'].includes(t.bridge??'');
export const isGradeSeparated=(t:Tags)=>isBridge(t)||['yes','building_passage'].includes(t.tunnel??'')||t.covered==='yes'||(Number(t.layer)<0&&Number(t.layer)>=-5);
export function isPublicPath(t:Tags){
 if(!types.has(t.highway)||t.area==='yes'||t.indoor==='yes'||t.motorroad==='yes'||(t.ford!==undefined&&t.ford!=='no')||(t.barrier!==undefined&&t.barrier!=='no')||t.locked==='yes'||t.construction!==undefined||t.proposed!==undefined||t['access:conditional']||t['foot:conditional']||t['bicycle:conditional']||t['vehicle:conditional']||t['seasonal']==='yes'||t['informal']==='yes'||(t.sac_scale&&t.sac_scale!=='hiking')||deny(t.access)||['driveway','parking_aisle','drive-through','emergency_access'].includes(t.service??''))return false;
 if(t.tunnel&& !['no','yes','building_passage'].includes(t.tunnel))return false;
 if(t.footway==='traffic_island'||t.sidewalk==='separate'&&t.cycleway==='separate')return false;
 const foot=!deny(t.foot)&&(yes(t.foot)||side(t.sidewalk)||side(t['sidewalk:both'])||side(t['sidewalk:left'])||side(t['sidewalk:right'])||(footDefaults.has(t.highway)&&t.sidewalk!=='no'&&t.sidewalk!=='separate'));
 const bike=!deny(t.bicycle)&&(yes(t.bicycle)||(!deny(t.vehicle)&& (bikeDefaults.has(t.highway)||cycle(t.cycleway)||cycle(t['cycleway:both'])||cycle(t['cycleway:left'])||cycle(t['cycleway:right']))));
 return foot||bike;
}
// Block explicitly closed ways, not bicycle-only paths with foot=no (or vice versa).
export function isClosedPath(t:Tags){return !isPublicPath(t)&&!!(deny(t.access)||deny(t.foot)||deny(t.bicycle)||t['access:conditional']||t['foot:conditional']||t['bicycle:conditional']||t['vehicle:conditional']||t.locked==='yes'||t.motorroad==='yes'||t.highway==='motorway'||t.highway==='trunk'||t.highway==='motorway_link'||t.highway==='trunk_link');}
export const ACCESS_RULES=2;
export type AccessGeometry={paths:Segment[];blockedPaths:Segment[];publicAreas:Ring[];excluded:Ring[];railAreas?:Ring[];waterAreas?:Ring[];bridgePaths?:Segment[];gradePaths?:Segment[];railTracks?:Segment[]};
// A narrow corridor, without extra GPS allowance, for a mapped path through a soft exclusion.
const NARROW=4;
const nearest=(p:Point,segments:Segment[]=[])=>segments.reduce((min,s)=>Math.min(min,distanceTo(p,s)),Infinity);
export function checkPathAccess(p:Point,tile:AccessGeometry,accuracy?:number|null){
 const limit=pathLimit(accuracy),distance=nearest(p,tile.paths);
 const result=(reason:'eligible'|'blocked'|'offpath')=>({reason,distance,limit});
 const restrictedDistance=nearest(p,tile.blockedPaths);
 // An unequivocally closer public path may pass beside a restricted way, never through an
 // identical or ambiguous geometry. Hard polygons (private, airport, military) always win.
 if(tile.excluded.some(r=>inside(p,r))||(restrictedDistance<=6&&!(distance<=NARROW&&distance+2<restrictedDistance)))return result('blocked');
 const water=(tile.waterAreas??[]).some(r=>inside(p,r));
 const railway=(tile.railAreas??[]).some(r=>inside(p,r));
 const railTrack=nearest(p,tile.railTracks)<=3;
 if(water&&(distance>NARROW||nearest(p,tile.bridgePaths)>NARROW))return result('blocked');
 if(railTrack&&(distance>NARROW||nearest(p,tile.gradePaths)>NARROW))return result('blocked');
 if(railway&&distance>NARROW)return result('blocked');
 if(water||railway||railTrack){
   // At runtime only sufficiently accurate fixes can use a narrow exception.
   // No accuracy parameter is supplied during offline geometry sampling.
   if(accuracy!==undefined&&(accuracy===null||!Number.isFinite(accuracy)||accuracy<0||accuracy>12))return result('offpath');
   return result('eligible');
 }
 if(distance<=BASE_PATH_DISTANCE||tile.publicAreas.some(r=>inside(p,r)))return result('eligible');
 if(distance<=limit&&limit>BASE_PATH_DISTANCE){
   const extra=limit-BASE_PATH_DISTANCE;
   if(![...tile.excluded,...(tile.waterAreas??[]),...(tile.railAreas??[])].some(r=>ringDistance(p,r)<=extra)&&restrictedDistance>6+extra&&nearest(p,tile.railTracks)>3+extra)return result('eligible');
 }
 return result('offpath');
}
