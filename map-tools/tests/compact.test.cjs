const assert=require('node:assert/strict');
const {packPoints,unpackPoints,packIds,unpackIds}=require('../game/compactGeo.ts');
const {buildVisualMap}=require('../scripts/visual-map.ts');
const {visualFeatures,fitRegion}=require('../game/visualLookup.ts');
const points=[{latitude:53.08,longitude:8.8},{latitude:53.0800001,longitude:8.7999999},{latitude:-89.9999999,longitude:-179.9999999},{latitude:89.9999999,longitude:179.9999999}];
assert.deepEqual(unpackPoints(packPoints(points)),points);
assert.throws(()=>unpackPoints('!'));assert.throws(()=>unpackPoints('g'));
const ids=['8b1fa123456789a','8b1fa123456789b','8a1fa123456789c'];assert.deepEqual(unpackIds(packIds(ids)),ids);assert.deepEqual(unpackIds(packIds([])),[]);assert.throws(()=>unpackIds(['8b','a']));
const nodes=new Map([[1,{lat:53.08,lon:8.8}],[2,{lat:53.0802,lon:8.8}],[3,{lat:53.0802,lon:8.8002}],[4,{lat:53.08,lon:8.8002}]]);
const ways=new Map([[1,{tags:{highway:'residential',name:'Synthetic test'},refs:[1,2]}],[2,{tags:{building:'yes'},refs:[1,2,3,4,1]}],[3,{tags:{highway:'footway'},refs:[1,999]}],[4,{tags:{waterway:'river'},refs:[1,3]}]]);
const pack=buildVisualMap(nodes,ways,0);assert.equal(pack.features.length,3);const r={latitude:53.08,longitude:8.8,latitudeDelta:.004,longitudeDelta:.004};assert.equal(visualFeatures(pack,r,true).length,3);assert.equal(visualFeatures(pack,r,false).length,2);assert.equal(visualFeatures(pack,{...r,latitude:40},true).length,0);assert.equal(buildVisualMap(nodes,ways,0,false).features.length,2);assert.equal(visualFeatures(pack,r,false).find(f=>f.kind==='road').name,'Synthetic test');assert(fitRegion(points,r).longitudeDelta<=360);
const series=Array.from({length:1000},(_,i)=>({latitude:(530800000+i*31)/1e7,longitude:(88000000-i*19)/1e7}));const raw=JSON.stringify(series).length,compressed=JSON.stringify(packPoints(series)).length;assert(compressed<raw/3);assert.deepEqual(unpackPoints(packPoints(series)),series);console.log(`Compact geometry, ID codec, Lite/HD visual lookup, missing data and fit tests passed. Synthetic geometry: ${raw} → ${compressed} characters.`);
const {visualBudget}=require('../game/visualLookup.ts');
const manyFeatures=Array.from({length:4000},(_,i)=>['major',packPoints(Array.from({length:20},(_,j)=>({latitude:53.08+j*.00001,longitude:8.8+i*.0000001}))),53.08,8.8,53.081,8.801]);
const largePack={version:1,features:manyFeatures,buckets:{'5308:880':manyFeatures.map((_,i)=>i)}};
for(const span of [.004,.04,.2,2]){const rr={latitude:53.08,longitude:8.8,latitudeDelta:span,longitudeDelta:span};const result=visualFeatures(largePack,rr,true),limit=visualBudget(span);assert(result.length>0);assert(result.length<=limit.features);assert(result.reduce((n,f)=>n+f.points.length,0)<=limit.points);}
console.log('Zoom-dependent geometry budgets passed (4,000 synthetic features).');
