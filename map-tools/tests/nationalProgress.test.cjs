const assert=require('node:assert/strict');
const {rootComplete,pickRoots,mergeRoot}=require('../scripts/national-progress.cjs');
const {split}=require('../scripts/build-germany.cjs');
const {checkedCatalog,parseCatalog,MAP_REPO}=require('../game/downloadCatalog.ts');
const now=Date.now(),stamp=now-1000;
const root={id:'de-grid-106-17',bounds:[53,8.5,53.5,9]},other={id:'de-grid-106-18',bounds:[53,9,53.5,9.5]};
function entry(r,generatedAt=stamp){const spec={bytes:4,sha256:'a'.repeat(64)};return {manifest:{schema:2,id:r.id,name:r.id,bounds:r.bounds,generatedAt,totalCells:1,source:'OpenStreetMap',license:'ODbL-1.0',bytes:8,files:{'path.json':spec,'visual.json':spec}},baseUrl:`https://github.com/${MAP_REPO}/releases/download/map-${r.id}-2026-12-06-aaaaaaaaaaaa`};}
const four=split(root).map(r=>entry(r));assert(rootComplete(root,four,stamp));assert(!rootComplete(root,four.slice(0,3),stamp));assert(!rootComplete(root,[...four.slice(0,3),entry(split(root)[3],stamp-1)],stamp));
assert.deepEqual(pickRoots([root,other],four,{[root.id]:{status:'exported',generatedAt:stamp}},now).map(r=>r.id),[other.id]);assert.deepEqual(pickRoots([root,other],[],{[root.id]:{status:'unresolved',attemptedAt:now}},now).map(r=>r.id),[other.id,root.id]);assert.deepEqual(pickRoots([root,other],[],{},now,'',true).map(r=>r.id),[root.id]);
assert.deepEqual(parseCatalog(JSON.stringify(four),now),four);assert.throws(()=>checkedCatalog([four[0],four[0]],now));assert.throws(()=>checkedCatalog([{...four[0],baseUrl:'https://example.com/file'}],now));assert.throws(()=>parseCatalog(' '.repeat(2_000_001),now));assert.deepEqual(checkedCatalog([entry(root,now-31*86400000)],now),[]);
assert.deepEqual(mergeRoot([entry(root)],[root][0],four.slice(0,1),false),[entry(root)]);assert.deepEqual(mergeRoot([entry(root)],root,four,true),four);assert.deepEqual(mergeRoot([],root,four.slice(0,2),false),four.slice(0,2));
console.log('Public catalog: fixed origin, duplicate and size rejection, stale filtering, complete subdivisions, resumable ordering passed. Synthetic fixtures only.');
