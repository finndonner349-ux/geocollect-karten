// Build-time only: turn regional OSM geometry into a fixed H3 catalogue.
import {polygonToCells, gridDisk} from 'h3-js';
import {ACCESS_RULES} from '../game/pathAccess';
import {buildTile, tileBounds, isPublicPath, isPublicArea, type Element, type Point, type Tile} from '../game/geography';
import {BREMEN_BOUNDS,type PackBounds} from '../game/regionalPacks';
import {idsInBounds, boundsOverlap, type Bounds} from '../game/offlineLookup';
export type PackedTile={urban:string[];eligible:string[];paths:number[];blockedPaths:number[];publicAreas:number[];excluded:number[];railAreas?:number[];waterAreas?:number[];bridgePaths?:number[];gradePaths?:number[];railTracks?:number[]};
export type RegionPack={version:2;accessRules:number;generatedAt:number;source:string;geometry:Point[][];tiles:Record<string,PackedTile>;totalCells:number;missing:number;blockedTiles:number};
type SourceIndex={generatedAt:number;source:string;elements:Element[];buckets:Record<string,number[]>;unresolved:Bounds[];missing:number};
export function precompute(index:SourceIndex,progress:(done:number,total:number)=>void=()=>{},coverage:PackBounds=BREMEN_BOUNDS):RegionPack{
 const candidates=new Set<string>();
 for(const [bucket,indices] of Object.entries(index.buckets)){
  if(!indices.some(i=>{const e=index.elements[i];return isPublicPath(e.tags??{})||isPublicArea(e);}))continue;
  const [y,x]=bucket.split(':').map(Number);const s=y*.01,w=x*.01,n=s+.01,e=w+.01;
  // Include neighbouring logical parents to handle H3's non-exact nesting at edges.
  for(const key of polygonToCells([[s,w],[s,e],[n,e],[n,w]],9))for(const id of gridDisk(key,1))candidates.add(id);
 }
 const elementBounds=index.elements.map(e=>{const points=e.geometry??e.members?.flatMap(m=>m.geometry??[])??[];let s=90,w=180,n=-90,x=-180;for(const p of points){s=Math.min(s,p.lat);w=Math.min(w,p.lon);n=Math.max(n,p.lat);x=Math.max(x,p.lon);}return [s,w,n,x] as Bounds;});
 const geometry:Point[][]=[],intern=new Map<string,number>();
 const refs=(items:Point[][])=>items.map(g=>{const hash=JSON.stringify(g);let id=intern.get(hash);if(id===undefined){id=geometry.push(g)-1;intern.set(hash,id);}return id;});
 const tiles:Record<string,PackedTile>={};let totalCells=0,blockedTiles=0,done=0;
 for(const key of [...candidates].sort()){
  const b=tileBounds(key);
  if(index.unresolved.some(r=>boundsOverlap(b,r))){blockedTiles++;}
  else {
   const elements=idsInBounds(b,index.buckets).filter(i=>boundsOverlap(b,elementBounds[i])).map(i=>index.elements[i]);
   const tile:Tile=buildTile(key,elements,index.generatedAt,coverage);
   if(tile.eligible.length){tiles[key]={urban:tile.urban.sort(),eligible:tile.eligible.sort(),paths:refs(tile.paths),blockedPaths:refs(tile.blockedPaths),publicAreas:refs(tile.publicAreas),excluded:refs(tile.excluded),railAreas:refs(tile.railAreas??[]),waterAreas:refs(tile.waterAreas??[]),bridgePaths:refs(tile.bridgePaths??[]),gradePaths:refs(tile.gradePaths??[]),railTracks:refs(tile.railTracks??[])};totalCells+=tile.eligible.length;}
  }
  if(++done%100===0||done===candidates.size)progress(done,candidates.size);
 }
 return {version:2,accessRules:ACCESS_RULES,generatedAt:index.generatedAt,source:index.source,geometry,tiles,totalCells,missing:index.missing,blockedTiles};
}
