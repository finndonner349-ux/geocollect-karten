const assert=require('node:assert/strict');
const {nationalPlan,split,intersects}=require('../scripts/build-germany.cjs');
const rect=[[8.51,53.01],[8.99,53.01],[8.99,53.49],[8.51,53.49],[8.51,53.01]];
const p=nationalPlan({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Polygon',coordinates:[rect]}}]});
assert.deepEqual(p.map(x=>x.id),['de-grid-106-17']);
assert(intersects([53.1,8.6,53.2,8.7],rect));assert(!intersects([47,5,47.5,5.5],rect));
const children=split(p[0]);assert.equal(new Set(children.map(c=>c.id)).size,4);assert.deepEqual(children.map(c=>c.bounds),[[53,8.5,53.25,8.75],[53,8.75,53.25,9],[53.25,8.5,53.5,8.75],[53.25,8.75,53.5,9]]);for(const c of children)assert(c.bufferedBounds[0]<c.bounds[0]&&c.bufferedBounds[3]>c.bounds[3]);
assert.throws(()=>nationalPlan({type:'Point',coordinates:[8,53]}));
console.log('National extract planning, conservative overlap, adaptive subdivision passed (synthetic extent).');
