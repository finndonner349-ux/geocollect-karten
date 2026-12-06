import {packPoints,unpackPoints,packIds,unpackIds,type PackedIds} from "./compactGeo";
import {OFFLINE_MAX_AGE, type Point, type Tile} from './geography';
type PackedTile={urban:string[];eligible:string[];paths:number[];blockedPaths:number[];publicAreas:number[];excluded:number[];railAreas?:number[];waterAreas?:number[];bridgePaths?:number[];gradePaths?:number[];railTracks?:number[]};
export type RegionPack={version:2|number;accessRules?:number;generatedAt:number;source:string;geometry:Point[][];tiles:Record<string,PackedTile>;totalCells:number;missing:number;blockedTiles:number};
type CompactTile=Omit<PackedTile,"urban"|"eligible"> & {urban:PackedIds;eligible:PackedIds};
export type CompactPack=Omit<RegionPack,"geometry"|"tiles"> & {geometry:string[];tiles:Record<string,CompactTile>};
export function compactPack(pack:RegionPack):CompactPack {return {...pack,version:3,geometry:pack.geometry.map(packPoints),tiles:Object.fromEntries(Object.entries(pack.tiles).map(([k,t])=>[k,{...t,urban:packIds(t.urban),eligible:packIds(t.eligible)}]))};}
export function packStatus(pack:RegionPack|CompactPack,now=Date.now()):'missing'|'stale'|'ready'{
 if((pack.accessRules!==undefined&&pack.accessRules!==2)||(pack.version!==2&&pack.version!==3)||!pack.generatedAt||!pack.totalCells||!Object.keys(pack.tiles).length)return 'missing';
 if(now<pack.generatedAt||now-pack.generatedAt>=OFFLINE_MAX_AGE)return 'stale';
 return 'ready';
}
export function unpackTile(pack:RegionPack|CompactPack,key:string,now=Date.now()):Tile{
 const status=packStatus(pack,now);
 if(status!=='ready')throw Error(status==='missing'?'Regional data not imported':'Regional data expired');
 const stored=Object.prototype.hasOwnProperty.call(pack.tiles,key)?pack.tiles[key]:undefined;
 const empty:Tile={offline:true,key,fetchedAt:pack.generatedAt,urban:[],eligible:[],paths:[],blockedPaths:[],publicAreas:[],excluded:[]};
 if(!stored)return empty; // No approved cells in this part of the extract.
 const read=(ids:number[])=>ids.map(id=>{const storedGeometry=pack.geometry[id];const g=typeof storedGeometry==="string"?unpackPoints(storedGeometry):storedGeometry;if(!Array.isArray(g)||!g.length)throw Error('Invalid regional geometry');return g;});
 const segments=(ids:number[])=>read(ids).map(g=>{if(g.length!==2)throw Error('Invalid path geometry');return [g[0],g[1]] as [Point,Point];});
 return {...empty,urban:pack.version===3?unpackIds(stored.urban as PackedIds):stored.urban as string[],eligible:pack.version===3?unpackIds(stored.eligible as PackedIds):stored.eligible as string[],paths:segments(stored.paths),blockedPaths:segments(stored.blockedPaths),publicAreas:read(stored.publicAreas),excluded:read(stored.excluded),...(pack.accessRules===2?{railAreas:read(stored.railAreas!),waterAreas:read(stored.waterAreas!),bridgePaths:segments(stored.bridgePaths!),gradePaths:segments(stored.gradePaths!),railTracks:segments(stored.railTracks!)}:{})};
}
