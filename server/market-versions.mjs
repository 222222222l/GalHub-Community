import {semver} from './plugin-bundle.mjs';
export function compareVersions(a,b) {
  if(!semver.test(a)||!semver.test(b))return 0;
  const parts = value => value.split('+')[0].match(/^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/).slice(1);
  const x=parts(a),y=parts(b);
  const compare=(a,b)=>a<b?-1:a>b?1:0;
  for(let i=0;i<3;i++){const n=compare(BigInt(x[i]),BigInt(y[i]));if(n)return n;}
  if(!x[3]||!y[3])return Number(!x[3])-Number(!y[3]);
  const left=x[3].split('.'),right=y[3].split('.');
  for(let i=0;i<Math.min(left.length,right.length);i++){
    const l=left[i],r=right[i],ln=/^\d+$/.test(l),rn=/^\d+$/.test(r);
    const n=ln&&rn?compare(BigInt(l),BigInt(r)):ln!==rn?(ln?-1:1):compare(l,r);
    if(n)return n;
  }
  return left.length-right.length;
}

export function installedReleases(plugins,feed,officialOrigin,origin) {
  const updates=[];
  for(const plugin of plugins.filter(p=>p.installed)){
    const candidates=feed.filter(row=>row.pluginId===plugin.id && row.sourceKind==='package' &&
      (plugin.marketListing ? plugin.marketOrigin===origin && row.id===plugin.marketListing :
       plugin.thirdParty ? !row.official && row.editions.some(e=>e.sha256===plugin.sha256) :
       row.official && officialOrigin && plugin.sha256));
    if(candidates.length!==1)continue;
    const row=candidates[0],editions=[...row.editions].sort((a,b)=>compareVersions(b.pluginVersion,a.pluginVersion));
    if(!editions.length)continue;
    updates.push({pluginId:plugin.id,listing:row.id,official:row.official,editions,
      newer:compareVersions(editions[0].pluginVersion,plugin.installedVersion)>0});
  }
  return updates;
}
