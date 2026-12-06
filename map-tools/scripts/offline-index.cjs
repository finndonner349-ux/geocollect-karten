// Build a small spatial index from OSM entities. No network or player data.
const STEP=0.01;
const denied=v=>Boolean(v&&!['yes','designated','permissive'].includes(v));
const relevant=t=>Boolean(t&&(t.highway||['rail','light_rail','narrow_gauge','subway','monorail','funicular'].includes(t.railway)||['park','garden','nature_reserve'].includes(t.leisure)||['residential','commercial','retail','industrial','military','railway','reservoir'].includes(t.landuse)||['square','city','town','village'].includes(t.place)||t.natural==='water'||t.water!==undefined||t.waterway==='riverbank'||['aerodrome','runway','apron','taxiway'].includes(t.aeroway)||t.military!==undefined||t.boundary==='protected_area'||denied(t.access)||denied(t.foot)));
const tagKeys=['highway','area','indoor','tunnel','bridge','ford','barrier','access:conditional','foot:conditional','locked','sidewalk','construction','proposed','access','foot','footway','service','bicycle','vehicle','bicycle:conditional','vehicle:conditional','cycleway','cycleway:left','cycleway:right','cycleway:both','sidewalk:left','sidewalk:right','sidewalk:both','motorroad','layer','covered','railway','seasonal','informal','sac_scale','landuse','place','leisure','natural','water','waterway','military','aeroway','boundary','protect_class'];
const compactTags=t=>Object.fromEntries(tagKeys.filter(k=>t[k]!==undefined).map(k=>[k,t[k]]));
const relationRelevant=t=>relevant(t)&&(t.type==='multipolygon'||t.type==='boundary');
function bbox(points){let s=90,w=180,n=-90,e=-180;for(const p of points){s=Math.min(s,p.lat);w=Math.min(w,p.lon);n=Math.max(n,p.lat);e=Math.max(e,p.lon);}return [s,w,n,e];}
function keys([s,w,n,e]){const out=[];for(let y=Math.floor(s/STEP);y<=Math.floor(n/STEP);y++)for(let x=Math.floor(w/STEP);x<=Math.floor(e/STEP);x++)out.push(`${y}:${x}`);return out;}
const PILOT=[52.75,8.3,53.7,9.2];
const overlap=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
function createIndex(nodes,ways,relations,generatedAt,coverage=PILOT,source="Geofabrik Bremen / OpenStreetMap"){
 const elements=[],buckets={};let missing=0;const unresolved=[];
 const geometry=way=>{if(!way||!Array.isArray(way.refs))return null;const p=way.refs.map(id=>nodes.get(id));return p.every(Boolean)&&p.length>=2?p:null;};
 const add=(element,points)=>{if(!points.length)return;const b=bbox(points);if(!overlap(b,coverage))return;const idx=elements.push(element)-1;const clipped=[Math.max(b[0],coverage[0]-.01),Math.max(b[1],coverage[1]-.01),Math.min(b[2],coverage[2]+.01),Math.min(b[3],coverage[3]+.01)];for(const k of keys(clipped))(buckets[k]??=[]).push(idx);};
 for(const way of ways.values()){if(!relevant(way.tags))continue;const g=geometry(way);if(g)add({type:'way',id:way.id,tags:compactTags(way.tags),geometry:g},g);else{missing++;const known=(way.refs??[]).map(id=>nodes.get(id)).filter(Boolean);if(known.length)unresolved.push(bbox(known));}}
 for(const rel of relations){const members=[];let incomplete=false;const known=[];for(const m of rel.members??[]){if(m.role==='inner')continue;if(m.type!=='way'){if(m.role==='outer')incomplete=true;continue;}const way=ways.get(m.id);const g=geometry(way);if(!g){incomplete=true;if(way)known.push(...way.refs.map(id=>nodes.get(id)).filter(Boolean));continue;}members.push({role:m.role,geometry:g});known.push(...g);}if(incomplete){missing++;if(known.length)unresolved.push(bbox(known));}if(members.length)add({type:'relation',id:rel.id,tags:compactTags(rel.tags),members},members.flatMap(m=>m.geometry));}
 // Incomplete ways/relations are excluded conservatively within their known bounds.
 return {version:1,generatedAt,source,elements,buckets,unresolved,missing};
}
module.exports={relevant,relationRelevant,createIndex,keys,bbox};
