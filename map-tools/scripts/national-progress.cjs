// A root counts as technically exported only if every quadrant is covered by a
// current verified release. Missing, stale, water-only and failed extracts are visible.
const assert=require('node:assert/strict');
const {split}=require('./build-germany.cjs');
function rootComplete(root,entries,stamp){
 const byId=new Map(entries.map(e=>[e.manifest.id,e.manifest]));
 function covered(r,depth){const m=byId.get(r.id);if(m&&m.generatedAt===stamp&&JSON.stringify(m.bounds)===JSON.stringify(r.bounds))return true;return depth<3&&split(r).every(child=>covered(child,depth+1));}
 return covered(root,0);
}
function pickRoots(plan,catalog,status,now=Date.now(),start='',pilot=false){
 const complete=r=>{const s=status[r.id];return !!s&&s.status==='exported'&&now-s.generatedAt<25*86400000&&rootComplete(r,catalog,s.generatedAt);};
 if(start){const r=plan.find(p=>p.id===start);assert(r,'Unknown start grid ID');return pilot?[r]:[r,...plan.filter(p=>p.id!==r.id&&!complete(p))];}
 if(pilot){const r=plan.find(p=>p.id==='de-grid-106-17')??plan[0];return [r];}
 // First unattempted, then least recently attempted unresolved/stale roots.
 return plan.filter(r=>!complete(r)).sort((a,b)=>(status[a.id]?.attemptedAt??0)-(status[b.id]?.attemptedAt??0)||a.id.localeCompare(b.id));
}
// Do not introduce overlapping parent/child packages on a partial rerun.
function mergeRoot(catalog,root,newEntries,complete){
 const under=e=>e.manifest.id===root.id||e.manifest.id.startsWith(root.id+'-');
 if(complete)return [...catalog.filter(e=>!under(e)),...newEntries];
 const result=[...catalog];
 for(const next of newEntries){const id=next.manifest.id;
  if(result.some(e=>e.manifest.id!==id&&(id.startsWith(e.manifest.id+'-')||e.manifest.id.startsWith(id+'-'))))continue;
  const i=result.findIndex(e=>e.manifest.id===id);if(i<0)result.push(next);else if(next.manifest.generatedAt>=result[i].manifest.generatedAt)result[i]=next;
 }return result;
}
module.exports={rootComplete,pickRoots,mergeRoot};
