import {unpackPoints} from './compactGeo';
// Pure validation / storage policy. No network, no player save data.
export type PackBounds=[number,number,number,number];
export const BREMEN_BOUNDS:PackBounds=[52.75,8.3,53.7,9.2];
export const PACK_FILES=['path.json','visual.json'] as const;
export type PackFile=typeof PACK_FILES[number];
export type FileSpec={bytes:number;sha256:string};
export type MobileManifest={schema:1|2;id:string;name:string;bounds:PackBounds;generatedAt:number;totalCells:number;source:string;license:'ODbL-1.0';files:Record<PackFile,FileSpec>;bytes:number};
export type CatalogEntry={manifest:MobileManifest;baseUrl:string};
export const STORAGE_LIMITS=[250,500,1000,2000] as const;
export type StorageLimit=typeof STORAGE_LIMITS[number];
export const DEFAULT_LIMIT:StorageLimit=500;
export const MAX_FILE_BYTES=24*1024*1024;
export const MAX_PACK_BYTES=48*1024*1024;
export const PACK_MAX_AGE=30*24*60*60*1000;
export function validId(id:unknown):id is string{return typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)&&id!=='embedded';}
export function validBounds(b:unknown):b is PackBounds{return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=-90&&b[2]<=90&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3]&&b[2]-b[0]<=2&&b[3]-b[1]<=2;}
export function within(p:{latitude:number;longitude:number},b:PackBounds){return p.latitude>=b[0]&&p.latitude<=b[2]&&p.longitude>=b[1]&&p.longitude<=b[3];}
export function validManifest(v:unknown,now=Date.now()):v is MobileManifest{
 if(!v||typeof v!=='object')return false;const m=v as MobileManifest;
 if((m.schema!==1&&m.schema!==2)||!validId(m.id)||typeof m.name!=='string'||!m.name.trim()||m.name.length>100||!validBounds(m.bounds)||!Number.isSafeInteger(m.generatedAt)||m.generatedAt<=0||m.generatedAt>now||!Number.isSafeInteger(m.totalCells)||m.totalCells<=0||m.license!=='ODbL-1.0'||typeof m.source!=='string'||!m.source.includes('OpenStreetMap')||!m.files)return false;
 let size=0;for(const k of PACK_FILES){const f=m.files[k];if(!f||!Number.isSafeInteger(f.bytes)||f.bytes<=0||f.bytes>MAX_FILE_BYTES||typeof f.sha256!=='string'||! /^[a-f0-9]{64}$/.test(f.sha256))return false;size+=f.bytes;}
 return size===m.bytes&&size<=MAX_PACK_BYTES;
}
export const isCurrent=(m:MobileManifest,now=Date.now())=>validManifest(m,now)&&now-m.generatedAt<PACK_MAX_AGE;
export function validEntry(v:unknown,now=Date.now()):v is CatalogEntry{if(!v||typeof v!=='object')return false;const e=v as CatalogEntry;return validManifest(e.manifest,now)&&typeof e.baseUrl==='string'&&/^https:\/\/[a-zA-Z0-9.-]+(?::443)?\/[A-Za-z0-9._/-]*$/.test(e.baseUrl)&&!e.baseUrl.includes('..');}
export const normalizeLimit=(v:unknown):StorageLimit=>STORAGE_LIMITS.includes(v as StorageLimit)?v as StorageLimit:DEFAULT_LIMIT;
export function canDownload(used:number,bytes:number,limit:StorageLimit,free:number){return [used,bytes,free].every(n=>Number.isSafeInteger(n)&&n>=0)&&bytes>0&&bytes<=MAX_PACK_BYTES&&used+bytes<=limit*1_000_000&&free>=bytes+50_000_000;}
// Do not accept malformed/mixed snapshots. External pack area percentages deliberately disabled.
export function validateData(m:MobileManifest,path:unknown,visual:unknown,now=Date.now()){
 if(!isCurrent(m,now)||!path||typeof path!=='object'||!visual||typeof visual!=='object')throw Error('Missing, stale or invalid regional data');
 const p=path as Record<string,any>,v=visual as Record<string,any>;
 if((p.accessRules!==undefined&&p.accessRules!==2)||p.version!==3||p.generatedAt!==m.generatedAt||p.totalCells!==m.totalCells||!Array.isArray(p.geometry)||!p.geometry.every((g:unknown)=>typeof g==='string')||!p.tiles||typeof p.tiles!=='object'||Array.isArray(p.tiles)||!Object.keys(p.tiles).length||v.version!==1||v.generatedAt!==m.generatedAt||!Array.isArray(v.features)||!v.features.length||!v.buckets||typeof v.buckets!=='object'||Array.isArray(v.buckets))throw Error('Regional data do not match manifest');
 // All eligibility remains in the existing precomputed H3/OSM safety format.
 let total=0;for(const [id,t] of Object.entries(p.tiles) as [string,any][]){if(!/^89[a-f0-9]{13}$/.test(id)||!t)throw Error('Invalid H3 tile');for(const k of ['urban','eligible']){const a=t[k];if(!Array.isArray(a)||a.length!==2||a.some((x:unknown)=>typeof x!=='string'||! /^[a-f0-9]*$/.test(x as string))||a[0].length>=15||a[1].length%(15-a[0].length)!==0)throw Error('Invalid compact H3 data');}total+=t.eligible[1].length/(15-t.eligible[0].length);for(const k of ['paths','blockedPaths','publicAreas','excluded',...(p.accessRules===2?['railAreas','waterAreas','bridgePaths','gradePaths','railTracks']:[])])if(!Array.isArray(t[k])||t[k].some((i:unknown)=>!Number.isSafeInteger(i)||Number(i)<0||Number(i)>=p.geometry.length))throw Error('Invalid regional geometry reference');}
 for(const g of p.geometry){if(unpackPoints(g).length<2)throw Error('Invalid regional geometry');}
 for(const f of v.features){if(!Array.isArray(f)||f.length<6||!['water','green','building','major','road','path','river','rail'].includes(f[0])||typeof f[1]!=='string'||f.slice(2,6).some((n:unknown)=>typeof n!=='number'||!Number.isFinite(n))||unpackPoints(f[1]).length<2)throw Error('Invalid regional visual geometry');}
 for(const [k,ids] of Object.entries(v.buckets)){if(!/^-?\d+:-?\d+$/.test(k)||!Array.isArray(ids)||ids.some((i:unknown)=>!Number.isSafeInteger(i)||Number(i)<0||Number(i)>=v.features.length))throw Error('Invalid visual index');}
 if(total!==m.totalCells)throw Error('Regional cell count mismatch');
 const kinds=new Set(['water','green','building','major','road','path','river','rail']);
 for(const f of v.features){if(!Array.isArray(f)||f.length<6||!kinds.has(f[0])||typeof f[1]!=='string'||!f[1]||!/^[A-Za-z0-9_-]+$/.test(f[1])||!f.slice(2,6).every(Number.isFinite)||f[2]>f[4]||f[3]>f[5]||f[2]<-90||f[4]>90||f[3]<-180||f[5]>180||(f[6]!==undefined&&typeof f[6]!=='string'))throw Error('Invalid visual feature');}
 for(const [key,ids] of Object.entries(v.buckets)){if(!/^-?\d+:-?\d+$/.test(key)||!Array.isArray(ids)||ids.some((i:unknown)=>!Number.isSafeInteger(i)||Number(i)<0||Number(i)>=v.features.length))throw Error('Invalid visual bucket');}
 return true;
}
