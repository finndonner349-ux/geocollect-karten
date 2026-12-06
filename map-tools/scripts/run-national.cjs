// PUBLIC map repository only. No app repository, no PAT, no Expo credentials.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const {nationalPlan,verifiedPack}=require('./build-germany.cjs');
const {releaseTag}=require('./publish-map-releases.cjs');
const {verifyRemote}=require('./verify-hosted-catalog.cjs');
const {checkedCatalog,MAP_REPO}=require('../game/downloadCatalog.ts');
const {rootComplete,pickRoots,mergeRoot}=require('./national-progress.cjs');
function cmd(program,args,allowMissing=false){const p=spawnSync(program,args,{encoding:'utf8',maxBuffer:4*1024*1024,timeout:120_000});if(p.error)throw p.error;if(p.status!==0){if(allowMissing&&/release not found/i.test(p.stderr??''))return null;throw Error(`${program} failed: ${(p.stderr??'').slice(-700)}`);}return p.stdout;}
const gh=(args,missing=false)=>cmd('gh',[...args,'--repo',MAP_REPO],missing);
function read(file,fallback){return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):fallback;}
async function main(){
 const [repoDir,pbf,extent,sourceUrl,sourceHash,mode,start='']=process.argv.slice(2);assert(repoDir&&pbf&&extent&&/^https:\/\/download\.geofabrik\.de\/europe\/germany\/germany-(latest|\d{6})\.osm\.pbf$/.test(sourceUrl)&&/^[a-f0-9]{64}$/.test(sourceHash)&&['pilot','deutschland'].includes(mode),'Invalid invocation');
 assert(process.env.GITHUB_REPOSITORY===MAP_REPO&&process.env.GH_TOKEN,'Wrong repository or missing workflow token');
 const info=JSON.parse(cmd('gh',['repo','view',MAP_REPO,'--json','nameWithOwner,visibility']));assert(info.nameWithOwner.toLowerCase()===MAP_REPO&&info.visibility==='PUBLIC','Only the separate public map repository is allowed');
 process.chdir(repoDir);const plan=nationalPlan(read(extent,null));
 let catalog=checkedCatalog(read('catalog.json',[]));const prior=read('coverage-status.json',{});const status=prior.roots??{};
 assert(status&&typeof status==='object'&&!Array.isArray(status),'Invalid coverage status');
 const deadline=Date.now()+(mode==='pilot'?40:245)*60_000;
 const work=path.join(process.env.RUNNER_TEMP,'national-batch');fs.mkdirSync(work,{recursive:true});
 function checkpoint(){const current=checkedCatalog(catalog);catalog=current;const roots=Object.fromEntries(plan.filter(r=>status[r.id]).map(r=>[r.id,status[r.id]]));const exported=plan.filter(r=>roots[r.id]?.status==='exported'&&rootComplete(r,catalog,roots[r.id].generatedAt)).length;
  const summary={status:exported===plan.length?'all-planning-roots-exported':'incomplete',note:'Technical extraction only, not a legal border or field-verified coverage. Unresolved cells are not advertised.',updatedAt:new Date().toISOString(),planned:plan.length,exported,packages:catalog.length,bytes:catalog.reduce((a,e)=>a+e.manifest.bytes,0),roots};
  fs.writeFileSync('catalog.json',JSON.stringify(catalog.sort((a,b)=>a.manifest.id.localeCompare(b.manifest.id)))+'\n');fs.writeFileSync('coverage-status.json',JSON.stringify(summary,null,2)+'\n');
  cmd('git',['add','catalog.json','coverage-status.json']);if(cmd('git',['status','--porcelain','--','catalog.json','coverage-status.json']).trim()){cmd('git',['commit','-m',`Map catalog: ${exported}/${plan.length} roots, ${catalog.length} packages`]);cmd('git',['push','origin','HEAD:main']);}
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`\nTechnisch exportiert: ${exported}/${plan.length} Raster; ${catalog.length} aktuelle Pakete; ${(summary.bytes/1e6).toFixed(1)} MB.\n`);console.log(`Status: ${exported}/${plan.length} Raster; ${catalog.length} Pakete`);
 }
 checkpoint();const roots=pickRoots(plan,catalog,status,Date.now(),start,mode==='pilot');
 let processed=0,failures=0;
 for(const root of roots){
  const remaining=Math.floor((deadline-Date.now())/1000);if(remaining<120)break;
  const out=path.join(work,root.id);fs.rmSync(out,{recursive:true,force:true});
  try{
   const proc=spawnSync('timeout',['--kill-after=30s',`${Math.min(remaining-60,1500)}s`,process.execPath,path.join(__dirname,'build-germany.cjs'),'build',extent,pbf,root.id,'1',out,'512'],{stdio:'inherit'});
   assert(!proc.error&&[0,2].includes(proc.status),'Generation failed or timed out');
   const report=read(path.join(out,'report.json'),null);assert(report&&report.requested.length===1&&report.requested[0]===root.id&&Array.isArray(report.results),'Incomplete root report');
   const candidates=report.results.filter(r=>r.status==='candidate').map(r=>{const dir=path.join(out,r.id);const {manifest:m}=verifiedPack(dir);assert(m.id===r.id&&m.generatedAt===Date.parse(report.sourceDate)&&m.files['path.json'].sha256===r.manifest.files['path.json'].sha256&&m.files['visual.json'].sha256===r.manifest.files['visual.json'].sha256,'Report mismatch');return {m,dir,entry:{manifest:m,baseUrl:`https://github.com/${MAP_REPO}/releases/download/${releaseTag(m)}`}};});
   const stamp=Date.parse(report.sourceDate);assert(candidates.length,'No playable candidate in this raster');const complete=proc.status===0&&!report.results.some(r=>r.status==='unresolved')&&rootComplete(root,candidates.map(c=>c.entry),stamp);
   checkedCatalog(candidates.map(c=>c.entry));
   // Publish technically checked data only. Beta app promotion is separate.
   for(const {m,dir,entry} of candidates){assert(Date.now()<deadline,'Publication time budget reached; rerun to resume');const tag=releaseTag(m),files=['path.json','visual.json','manifest.json'].map(k=>path.join(dir,k));const found=gh(['release','view',tag,'--json','isDraft'],true);
    if(found===null)gh(['release','create',tag,...files,'--target','main','--title',m.name,'--notes',`Technisch geprüfter Kartenkandidat. Keine Garantie für reale Zugänglichkeit oder Vollständigkeit.\n\n© OpenStreetMap contributors / Geofabrik · ODbL 1.0\nhttps://www.openstreetmap.org/copyright\nhttps://opendatacommons.org/licenses/odbl/1-0/\nQuelle: ${sourceUrl}\nSHA256: ${sourceHash}\nDatenstand: ${report.sourceDate}\nVeränderte regionale Datenbank. Schilder haben Vorrang.`, '--draft']);
    else if(JSON.parse(found).isDraft)gh(['release','upload',tag,...files,'--clobber']);
    if(found===null||JSON.parse(found).isDraft)gh(['release','edit',tag,'--draft=false','--latest=false']);
    await verifyRemote(entry);
   }
   // Only replace an old subdivision after ALL new releases and checks passed.
   catalog=mergeRoot(catalog,root,candidates.map(c=>c.entry),complete);
   if(!complete)failures++;
   status[root.id]={status:complete?'exported':'partial',attemptedAt:Date.now(),generatedAt:stamp,packages:candidates.length,missingGeometry:report.results.reduce((n,r)=>n+(r.missingGeometry??0),0),blockedTiles:report.results.reduce((n,r)=>n+(r.blockedTiles??0),0),unresolved:report.results.filter(r=>r.status==='unresolved').map(r=>({id:r.id,error:String(r.error).slice(0,200)}))};
  }catch(e){failures++;console.error(root.id+': '+e.message);const prev=status[root.id];status[root.id]={...prev,status:prev?.status==='exported'&&rootComplete(root,catalog,prev.generatedAt)?'exported':'unresolved',attemptedAt:Date.now(),lastError:String(e.message).slice(0,240)};}
  finally{fs.rmSync(out,{recursive:true,force:true});}
  // Fatal if a push fails; do not generate more on an uncommitted checkpoint.
  checkpoint();processed++;
 }
 console.log(`Bearbeitet: ${processed}; nicht erfolgreich: ${failures}. Details in coverage-status.json.`);
 if(mode==='pilot'&&(!processed||failures))process.exitCode=2;
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
