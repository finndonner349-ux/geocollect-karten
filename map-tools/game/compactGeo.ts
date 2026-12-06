// Lossless for OSM's 1e-7 degree coordinate grid. Printable base-32 varints.
export type GeoPoint={latitude:number;longitude:number};
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function put(n:number){let s='';do{const digit=n%32;n=Math.floor(n/32);s+=alphabet[digit+(n?32:0)];}while(n);return s;}
export function packPoints(points:GeoPoint[]):string{let a=0,b=0,s='';for(const p of points){const x=Math.round(p.latitude*1e7),y=Math.round(p.longitude*1e7);for(const d of [x-a,y-b])s+=put(d<0?-2*d-1:2*d);a=x;b=y;}return s;}
export function unpackPoints(s:string):GeoPoint[]{let a=0,b=0,n=0,m=1,i=0;const out:GeoPoint[]=[];for(const c of s){const d=alphabet.indexOf(c);if(d<0||m>2**40)throw Error('Invalid coordinate encoding');n+=(d%32)*m;if(d>=32){m*=32;continue;}const value=n%2?-(n+1)/2:n/2;if(i++%2===0)a+=value;else{b+=value;if(Math.abs(a)>900000000||Math.abs(b)>1800000000)throw Error('Invalid coordinate');out.push({latitude:a/1e7,longitude:b/1e7});}n=0;m=1;}if(m!==1||i%2)throw Error('Truncated coordinate encoding');return out;}
// All H3 IDs in one tile have a common prefix. Store that prefix once.
export type PackedIds=[string,string];
export function packIds(ids:string[]):PackedIds{if(!ids.length)return ['',''];let p=ids[0].slice(0,14);for(const id of ids){if(!/^[a-f0-9]{15}$/.test(id))throw Error('Invalid H3 ID');while(!id.startsWith(p))p=p.slice(0,-1);}return [p,ids.map(id=>id.slice(p.length)).join('')];}
export function unpackIds([prefix,tail]:PackedIds):string[]{const len=15-prefix.length;if(len<1||tail.length%len!==0||!/^[a-f0-9]*$/.test(prefix+tail))throw Error('Invalid H3 encoding');const out:string[]=[];for(let i=0;i<tail.length;i+=len)out.push(prefix+tail.slice(i,i+len));return out;}
