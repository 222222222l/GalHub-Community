import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {piEnvironment} from '../server/pi-environment.mjs';
test('Windows Vertex uses existing gcloud ADC and active project without publishing secrets',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-gcloud-'));t.after(()=>rm(dir,{recursive:true,force:true}));const root=join(dir,'gcloud');await mkdir(join(root,'configurations'),{recursive:true});await writeFile(join(root,'application_default_credentials.json'),'{}');await writeFile(join(root,'active_config'),'studio');await writeFile(join(root,'configurations','config_studio'),'[core]\nproject = fixture-project\n[ai]\nregion = fixture-region\n');
 const base={APPDATA:dir,OTHER_SETTING:'keep'},env=await piEnvironment(base);assert.equal(env.GOOGLE_APPLICATION_CREDENTIALS,join(root,'application_default_credentials.json'));assert.equal(env.GOOGLE_CLOUD_PROJECT,'fixture-project');assert.equal(env.GOOGLE_CLOUD_LOCATION,'fixture-region');assert.equal(base.GOOGLE_CLOUD_PROJECT,undefined);assert.equal(env.OTHER_SETTING,'keep');
 const explicit=await piEnvironment({...base,GOOGLE_APPLICATION_CREDENTIALS:'explicit-adc',GOOGLE_CLOUD_PROJECT:'explicit-project',GOOGLE_CLOUD_LOCATION:'explicit-location'});assert.equal(explicit.GOOGLE_APPLICATION_CREDENTIALS,'explicit-adc');assert.equal(explicit.GOOGLE_CLOUD_PROJECT,'explicit-project');assert.equal(explicit.GOOGLE_CLOUD_LOCATION,'explicit-location');
 await writeFile(join(root,'active_config'),'../elsewhere');const fallback=await piEnvironment(base);assert.equal(fallback.GOOGLE_CLOUD_PROJECT,undefined);assert.equal(fallback.GOOGLE_CLOUD_LOCATION,'global');
});
