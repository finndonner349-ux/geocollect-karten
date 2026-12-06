// Real H3 synthetic test. Does not use real roads or call any web service.
const assert=require('node:assert/strict');
const {createIndex}=require('../scripts/offline-index.cjs');
const {precompute}=require('../scripts/precompute.ts');
const {packStatus,unpackTile}=require('../game/regionPack.ts');
const {tileKey,resolveCell,OFFLINE_MAX_AGE}=require('../game/geography.ts');
const p={latitude:53.08,longitude:8.8},now=Date.now();
const nodes=new Map([[1,{lat:53.0798,lon:8.8}],[2,{lat:53.0802,lon:8.8}]]);
const ways=new Map([[1,{id:1,tags:{highway:'footway'},refs:[1,2]}]]);
const pack=precompute(createIndex(nodes,ways,[],now));
assert(pack.totalCells>0);assert.equal(packStatus(pack,now),'ready');
assert.equal(packStatus(pack,now+OFFLINE_MAX_AGE),'stale');
assert.equal(packStatus({...pack,totalCells:0},now),'missing');
const tile=unpackTile(JSON.parse(JSON.stringify(pack)),tileKey(p),now);
assert(tile.offline);assert(tile.eligible.includes(resolveCell(p,tile,now)));
assert.equal(resolveCell(p,tile,now+OFFLINE_MAX_AGE),null);
assert.equal(unpackTile(pack,'absent',now).eligible.length,0);
const restricted=precompute(createIndex(nodes,new Map([[1,{id:1,tags:{highway:'footway',access:'private'},refs:[1,2]}]]),[],now));
assert.equal(restricted.totalCells,0);
console.log('Regional catalogue and GPS validation passed (synthetic geometry).');
const {compactPack}=require('../game/regionPack.ts');
const compact=JSON.parse(JSON.stringify(compactPack(pack)));
assert.equal(packStatus(compact,now),'ready');
assert.deepEqual(unpackTile(compact,tileKey(p),now),tile);
assert.equal(resolveCell(p,unpackTile(compact,tileKey(p),now),now),resolveCell(p,tile,now));
console.log('Real H3 compact catalogue round-trip passed.');
// A small synthetic extract outside Bremen proves that the regional importer is no longer tied to the pilot.
const other={latitude:52.52,longitude:13.4},box=[52.51,13.39,52.53,13.41];
const otherNodes=new Map([[1,{lat:52.5198,lon:13.4}],[2,{lat:52.5202,lon:13.4}]]);
const otherPack=precompute(createIndex(otherNodes,ways,[],now,box,'Synthetic OpenStreetMap fixture'),()=>{},box);
assert(otherPack.totalCells>0);const {setCoverage}=require('../game/mapCoverage.ts');setCoverage(box);try{assert(resolveCell(other,unpackTile(otherPack,tileKey(other),now),now));}finally{setCoverage([52.75,8.3,53.7,9.2]);}
console.log('Synthetic regional H3 import outside Bremen passed.');

// The real importer must retain bicycle and bridge tags and the new safety geometry.
const bridgeNodes=new Map(nodes);bridgeNodes.set(3,{lat:53.0795,lon:8.7995});bridgeNodes.set(4,{lat:53.0795,lon:8.8005});bridgeNodes.set(5,{lat:53.0805,lon:8.8005});bridgeNodes.set(6,{lat:53.0805,lon:8.7995});
const bridgeWays=new Map([[1,{id:1,tags:{highway:'cycleway',foot:'no',bicycle:'designated',bridge:'yes'},refs:[1,2]}],[2,{id:2,tags:{natural:'water'},refs:[3,4,5,6,3]}]]);
const idx=createIndex(bridgeNodes,bridgeWays,[],now);assert.equal(idx.elements.find(e=>e.id===1).tags.bicycle,'designated');
const bridgePack=compactPack(precompute(idx));assert.equal(bridgePack.accessRules,2);
const bridgeTile=unpackTile(JSON.parse(JSON.stringify(bridgePack)),tileKey(p),now);assert(bridgeTile.waterAreas.length);assert(bridgeTile.bridgePaths.length);assert(resolveCell(p,bridgeTile,now,5));
assert.equal(resolveCell(p,bridgeTile,now,20),null);assert.equal(resolveCell(p,{...bridgeTile,bridgePaths:[]},now,5),null);
console.log('New access geometry and tags survive compact regional pack round trip.');
