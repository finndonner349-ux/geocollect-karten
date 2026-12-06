const assert=require('node:assert/strict');
const {targetName,approvedIds,releaseTag}=require('../scripts/publish-map-releases.cjs');
assert.equal(targetName('example/maps','example/private'),'example/maps');assert.throws(()=>targetName('example/private','EXAMPLE/PRIVATE'));assert.throws(()=>targetName('https://example.com/maps','example/private'));
assert.deepEqual(approvedIds('de-grid-105-26, de-grid-105-27'),['de-grid-105-26','de-grid-105-27']);for(const bad of ['', '../private','a,a','all/../x'])assert.throws(()=>approvedIds(bad));
const m={id:'de-grid-105-26',generatedAt:Date.UTC(2026,11,5),files:{'path.json':{sha256:'a'.repeat(64)},'visual.json':{sha256:'b'.repeat(64)}}};assert.match(releaseTag(m),/^map-de-grid-105-26-2026-12-05-[a-f0-9]{12}$/);assert.notEqual(releaseTag(m),releaseTag({...m,files:{...m.files,'visual.json':{sha256:'c'.repeat(64)}}}));console.log('Map release input protection and immutable release tags (no live GitHub test).');
