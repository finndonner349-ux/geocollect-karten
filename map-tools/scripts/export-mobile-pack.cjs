// Build-time tool. No network or player data. Supply a validated, complete regional OSM extract.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {validManifest,validateData,PACK_FILES,MAX_FILE_BYTES}=require('../game/regionalPacks.ts');
const {encodeMapIndices,decodeMapIndices}=require('../game/compactIndices.ts');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function exportMobile({id,name,bounds,sourceDir,out,now=Date.now()}){
 assert(!fs.existsSync(out),'Choose a new output directory');
 const buffers={},parsed={},files={};
 for(const k of PACK_FILES){const f=path.join(sourceDir,k),info=fs.statSync(f);assert(info.size>0&&info.size<=MAX_FILE_BYTES*2,'Input too large or empty; split the region: '+k);parsed[k]=JSON.parse(fs.readFileSync(f,'utf8'));}
 const [packedPath,packedVisual]=encodeMapIndices(parsed['path.json'],parsed['visual.json']);
 for(const [k,obj] of [['path.json',packedPath],['visual.json',packedVisual]]){const b=Buffer.from(JSON.stringify(obj));assert(b.length<=MAX_FILE_BYTES,'Compact file still too large: '+k);buffers[k]=b;files[k]={bytes:b.length,sha256:sha(b)};}
 const p=parsed['path.json'];const m={schema:2,id,name,bounds,generatedAt:p.generatedAt,totalCells:p.totalCells,source:'© OpenStreetMap contributors / Geofabrik · https://www.openstreetmap.org/copyright',license:'ODbL-1.0',files,bytes:Object.values(files).reduce((s,v)=>s+v.bytes,0)};
 assert(validManifest(m,now),'Invalid mobile manifest');validateData(m,p,parsed['visual.json'],now);
 // A new package must also satisfy the mobile decoder limits before it leaves the exporter.
 const [decodedPath,decodedVisual]=decodeMapIndices(m.schema,JSON.parse(buffers['path.json'].toString()),JSON.parse(buffers['visual.json'].toString()));validateData(m,decodedPath,decodedVisual,now);
 fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});const tmp=fs.mkdtempSync(path.join(path.dirname(path.resolve(out)),'.geo-mobile-'));
 try{for(const k of PACK_FILES){fs.writeFileSync(path.join(tmp,k),buffers[k]);fs.writeFileSync(path.join(tmp,k+'.gz'),zlib.gzipSync(buffers[k],{level:9}));}fs.writeFileSync(path.join(tmp,'manifest.json'),JSON.stringify(m,null,2)+'\n');fs.renameSync(tmp,out);}catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e;}return m;
}
function verify(dir,now=Date.now()){const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));assert(validManifest(m,now),'Invalid manifest');const parsed={};for(const k of PACK_FILES){const b=fs.readFileSync(path.join(dir,k));assert(b.length===m.files[k].bytes&&sha(b)===m.files[k].sha256,'Corrupt map file: '+k);parsed[k]=JSON.parse(b.toString('utf8'));}const [p,v]=decodeMapIndices(m.schema,parsed['path.json'],parsed['visual.json']);validateData(m,p,v,now);return m;}
if(require.main===module)try{const [mode,id,name,bounds,sourceDir,out]=process.argv.slice(2);if(mode==='verify')console.log(verify(id));else if(mode==='export'&&out)console.log(exportMobile({id,name,bounds:bounds.split(',').map(Number),sourceDir,out}));else throw Error('export <id> <name> <south,west,north,east> <directory-with-path.json-and-visual.json> <new-output> | verify <directory>');}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={exportMobile,verify};
