// Lossless index compression for map files only. No changes to H3 IDs or safety coordinates.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MAX_LIST=200_000, MAX_REFERENCES=2_000_000;
const refs=['paths','blockedPaths','publicAreas','excluded'] as const;
export type IndexList=number[]|string;
export function encodeIndices(values:number[]):IndexList{
 let out='',prev=0;for(const value of values){if(!Number.isSafeInteger(value)||value<0||value>0x7fffffff)throw Error('Invalid map index');const d=value-prev;prev=value;let n=d<0?-2*d-1:2*d;do{const digit=n%32;n=Math.floor(n/32);out+=alphabet[digit+(n?32:0)];}while(n);}
 return out.length+2<JSON.stringify(values).length?out:values;
}
export function decodeIndices(value:unknown,upper:number):number[]{
 if(!Number.isSafeInteger(upper)||upper<0)throw Error('Invalid map index bound');
 const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<upper;
 if(Array.isArray(value)){if(value.length>MAX_LIST||!value.every(valid))throw Error('Invalid map index');return value;}
 if(typeof value!=='string')throw Error('Invalid index encoding');
 const out:number[]=[];let n=0,m=1,prev=0;for(const c of value){const d=alphabet.indexOf(c);if(d<0||m>2**30)throw Error('Invalid index encoding');n+=(d%32)*m;if(d>=32){m*=32;continue;}prev+=n%2?-(n+1)/2:n/2;if(!valid(prev)||out.length>=MAX_LIST)throw Error('Map index out of bounds or list too large');out.push(prev);n=0;m=1;}
 if(m!==1)throw Error('Truncated map index');return out;
}
// Wire files carry marker, decoded files retain the existing runtime format.
export function encodeMapIndices(path:any,visual:any){
 return [{...path,indexEncoding:'delta-v1',tiles:Object.fromEntries(Object.entries(path.tiles).map(([id,t]:[string,any])=>[id,{...t,...Object.fromEntries(refs.map(k=>[k,encodeIndices(t[k])]))}]))},{...visual,indexEncoding:'delta-v1',buckets:Object.fromEntries(Object.entries(visual.buckets).map(([id,v])=>[id,encodeIndices(v as number[])]))}];
}
export function decodeMapIndices(schema:number,path:any,visual:any):[any,any]{
 if(schema===1){if(path?.indexEncoding||visual?.indexEncoding)throw Error('Unexpected index encoding');return [path,visual];}
 if(schema!==2||path?.indexEncoding!=='delta-v1'||visual?.indexEncoding!=='delta-v1'||!Array.isArray(path.geometry)||!Array.isArray(visual.features)||!path.tiles||typeof path.tiles!=='object'||Array.isArray(path.tiles)||!visual.buckets||typeof visual.buckets!=='object'||Array.isArray(visual.buckets))throw Error('Invalid compact map files');
 // Mutate newly parsed objects to avoid duplicating entire packages in RAM.
 let count=0;const checked=(v:unknown,upper:number)=>{const a=decodeIndices(v,upper);count+=a.length;if(count>MAX_REFERENCES)throw Error('Too many decoded map references; split package');return a;};
 for(const t of Object.values(path.tiles) as any[])for(const k of refs)t[k]=checked(t[k],path.geometry.length);
 for(const key of Object.keys(visual.buckets))visual.buckets[key]=checked(visual.buckets[key],visual.features.length);
 delete path.indexEncoding;delete visual.indexEncoding;return [path,visual];
}
