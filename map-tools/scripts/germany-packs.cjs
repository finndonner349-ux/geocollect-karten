// Offline operator tooling. Does not download, host or publish data, and never modifies a live catalog.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
// 0.5-degree planning grid covering a conservative Germany bounding rectangle.
// This is not a border polygon: cells outside Germany must be excluded in a reviewed extract.
function plan(){const out=[];for(let y=94;y<111;y++)for(let x=10;x<32;x++){const id=`de-grid-${y}-${x}`;const bounds=[y/2,x/2,(y+1)/2,(x+1)/2];out.push({id,name:`Deutschland · ${bounds[0]}° N / ${bounds[1]}° O`,bounds,bufferedBounds:[bounds[0]-.03,bounds[1]-.03,bounds[2]+.03,bounds[3]+.03]});}return out;}
function extractArgs(pbf,entry,out){const [s,w,n,e]=entry.bufferedBounds;return ['extract','--strategy','smart','--bbox',[w,s,e,n].join(','),'-o',out,pbf];}
function catalogFromApproved(root,approval,base,verify){
 assert(/^https:\/\/[a-zA-Z0-9.-]+(?::443)?\/[A-Za-z0-9._/-]*$/.test(base)&&!base.includes('..'),'HTTPS map base required');
 assert(Array.isArray(approval)&&approval.every(id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(id))&&new Set(approval).size===approval.length,'Explicit unique reviewed IDs required');
 return approval.sort().map(id=>{const manifest=verify(path.join(root,id));assert(manifest.id===id,'Manifest ID mismatch');assert(Date.now()-manifest.generatedAt<30*86400000,'Expired package');return {manifest,baseUrl:base.replace(/\/$/,'')+'/'+id};});
}
function run(cmd,args){const result=spawnSync(cmd,args,{stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)throw Error(cmd+' failed: '+result.status);}
if(require.main===module)try{
 const [mode,...args]=process.argv.slice(2);
 if(mode==='plan'&&args.length===1){fs.writeFileSync(args[0],JSON.stringify(plan(),null,2)+'\n',{flag:'wx'});console.log('Planning grid only. No available maps.');}
 else if(mode==='extract'&&args.length===3){const [id,pbf,out]=args,entry=plan().find(x=>x.id===id);assert(entry,'Unknown grid ID');assert(fs.statSync(pbf).isFile()&&!fs.existsSync(out),'Existing source and new output required');run('osmium',extractArgs(path.resolve(pbf),entry,path.resolve(out)));console.log('Extract candidate only; check full relations, boundary safety and completeness.');}
 else if(mode==='build'&&args.length===4){const [id,pbf,sourceDate,out]=args,entry=plan().find(x=>x.id===id);assert(entry,'Unknown grid ID');run(process.execPath,[path.join(__dirname,'import-region.cjs'),id,entry.name,entry.bounds.join(','),path.resolve(pbf),sourceDate,path.resolve(out)]);}
 else if(mode==='batch'&&args.length===4){
  const [pbf,sourceDate,idFile,rootArg]=args,root=path.resolve(rootArg),ids=JSON.parse(fs.readFileSync(idFile,'utf8')),entries=plan();
  assert(Array.isArray(ids)&&ids.length>0&&ids.length<=8&&new Set(ids).size===ids.length&&ids.every(id=>entries.some(e=>e.id===id)),'Choose 1–8 distinct planned IDs per batch');
  assert(fs.statSync(pbf).isFile()&&!fs.existsSync(root),'Existing PBF and new output directory required');
  const stamp=Date.parse(sourceDate);assert(Number.isFinite(stamp)&&stamp<=Date.now()&&Date.now()-stamp<30*86400000,'Actual recent source date required');
  fs.mkdirSync(root,{recursive:true});const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'geo-grid-')),report=[];
  try{for(const id of ids){const e=entries.find(x=>x.id===id),cut=path.join(tmp,id+'.osm.pbf');try{run('osmium',extractArgs(path.resolve(pbf),e,cut));run(process.execPath,[path.join(__dirname,'import-region.cjs'),id,e.name,e.bounds.join(','),cut,sourceDate,path.join(root,id)]);const m=JSON.parse(fs.readFileSync(path.join(root,id,'manifest.json'),'utf8'));report.push({id,status:'candidate',bytes:m.bytes,totalCells:m.totalCells});}catch(err){report.push({id,status:'failed',error:String(err.message)});}finally{fs.rmSync(cut,{force:true});}}}finally{fs.rmSync(tmp,{recursive:true,force:true});fs.writeFileSync(path.join(root,'build-report.json'),JSON.stringify(report,null,2)+'\n');}
  console.log('Candidate packages only. See build-report.json; review all before publishing.');if(report.some(x=>x.status==='failed'))process.exitCode=1;
 }
 else if(mode==='catalog'&&args.length===4){const [root,approval,base,out]=args;const {verify}=require('./export-mobile-pack.cjs');const entries=catalogFromApproved(root,JSON.parse(fs.readFileSync(approval,'utf8')),base,verify);fs.writeFileSync(out,JSON.stringify(entries,null,2)+'\n',{flag:'wx'});console.log(entries.length+' reviewed entries; nothing uploaded.');}
 else throw Error('Usage: bun scripts/germany-packs.cjs plan OUTPUT.json | extract ID INPUT.osm.pbf OUTPUT.osm.pbf | build ID BUFFERED.osm.pbf SOURCE-DATE-ISO NEW-DIR | batch SOURCE.osm.pbf SOURCE-DATE-ISO SELECTED-IDS.json NEW-PACK-ROOT | catalog PACK-ROOT APPROVED-IDS.json HTTPS-BASE NEW-CATALOG.json');
}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={plan,extractArgs,catalogFromApproved};
