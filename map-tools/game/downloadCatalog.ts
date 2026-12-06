import {validEntry,isCurrent,type CatalogEntry} from './regionalPacks';
// Fixed, public data-only repository. No GPS, profile or token in the request.
export const MAP_REPO='finndonner349-ux/geocollect-karten';
export const CATALOG_URL=`https://raw.githubusercontent.com/${MAP_REPO}/main/catalog.json`;
export const MAX_CATALOG_BYTES=2_000_000;
export function checkedCatalog(value:unknown,now=Date.now()):CatalogEntry[]{
 if(!Array.isArray(value)||value.length>2500)throw Error('Invalid map catalog');
 const ids=new Set<string>();const result:CatalogEntry[]=[];
 for(const row of value){
  if(!validEntry(row,now)||ids.has(row.manifest.id))throw Error('Invalid or duplicate map entry');
  const id=row.manifest.id;
  if(!/^de-grid-\d+-\d+(?:-[0-3]){0,3}$/.test(id))throw Error('Unexpected region ID');
  const prefix=`https://github.com/${MAP_REPO}/releases/download/map-${id}-`;
  if(!row.baseUrl.startsWith(prefix)||!/^\d{4}-\d{2}-\d{2}-[a-f0-9]{12}$/.test(row.baseUrl.slice(prefix.length)))throw Error('Unexpected map download address');
  ids.add(id);if(isCurrent(row.manifest,now))result.push(row);
 }
 return result;
}
export function parseCatalog(text:string,now=Date.now()){if(text.length>MAX_CATALOG_BYTES)throw Error('Map catalog too large');return checkedCatalog(JSON.parse(text),now);}
