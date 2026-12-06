// Experimental regional importer. Uses a SMALL, externally prepared and buffered PBF extract.
// This does not claim complete nationwide coverage or administrative boundary totals.
const fs=require('node:fs'),path=require('node:path'),{pipeline}=require('node:stream/promises'),{Writable}=require('node:stream');
const parseOSM=require('osm-pbf-parser'),{relationRelevant,createIndex}=require('./offline-index.cjs');
const {precompute}=require('./precompute.ts'),{compactPack}=require('../game/regionPack.ts'),{buildVisualMap}=require('./visual-map.ts');
const {validBounds,validId,PACK_MAX_AGE}=require('../game/regionalPacks.ts');
const {exportMobile}=require('./export-mobile-pack.cjs');
async function main(){
 const [id,name,boundsArg,pbf,sourceDate,out]=process.argv.slice(2);const bounds=boundsArg?.split(',').map(Number),generatedAt=Date.parse(sourceDate??'');
 if(!validId(id)||!name||!validBounds(bounds)||!pbf||!out||!Number.isFinite(generatedAt)||generatedAt>Date.now()||Date.now()-generatedAt>=PACK_MAX_AGE)throw Error('Aufruf: bun scripts/import-region.cjs ID NAME SOUTH,WEST,NORTH,EAST PFAD.osm.pbf QUELLDATUM-ISO NEUER-AUSGABEORDNER');
 if(fs.existsSync(out))throw Error('Ausgabe existiert bereits');const size=fs.statSync(pbf).size;if(size<10000||size>100*1024*1024)throw Error('Nur kleine PBF-Ausschnitte (10 KB bis 100 MiB). Deutschland nicht als Ganzes verarbeiten.');
 const nodes=new Map(),ways=new Map(),relations=[];
 await pipeline(fs.createReadStream(pbf),parseOSM(),new Writable({objectMode:true,write(items,_,done){try{for(const item of Array.isArray(items)?items:[items]){if(item.type==='node'&&Number.isFinite(item.lat)&&Number.isFinite(item.lon))nodes.set(item.id,{lat:item.lat,lon:item.lon});else if(item.type==='way')ways.set(item.id,{id:item.id,tags:item.tags??{},refs:item.refs});else if(item.type==='relation'&&relationRelevant(item.tags))relations.push({id:item.id,tags:item.tags,members:item.members});}done();}catch(e){done(e);}}}));
 if(nodes.size<1000||ways.size<100)throw Error('Zu wenige Quelldaten');
 const source='© OpenStreetMap contributors / Geofabrik · ODbL 1.0 · https://www.openstreetmap.org/copyright';
 // Preserve neighboring exclusion geometry and urban classification at the core edges.
 const buffered=[Math.max(-90,bounds[0]-.03),Math.max(-180,bounds[1]-.03),Math.min(90,bounds[2]+.03),Math.min(180,bounds[3]+.03)];
 const index=createIndex(nodes,ways,relations,generatedAt,buffered,source);
 const p=compactPack(precompute(index,(done,total)=>console.log(`H3: ${done}/${total}`),bounds));const v=buildVisualMap(nodes,ways,generatedAt,false,bounds);
 if(!p.totalCells||!v.features.length)throw Error('Keine brauchbaren Daten');
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'geocollect-region-'));
 try{fs.writeFileSync(path.join(tmp,'path.json'),JSON.stringify(p));fs.writeFileSync(path.join(tmp,'visual.json'),JSON.stringify(v));console.log(exportMobile({id,name,bounds,sourceDir:tmp,out}));}finally{fs.rmSync(tmp,{recursive:true,force:true});}
 console.log('Experimenteller Export. Vollständigkeit, Grenzen, Zugang, H3-Übergänge und Geräteperformance vor Veröffentlichung prüfen.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
