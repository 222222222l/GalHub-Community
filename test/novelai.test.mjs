import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {validateMediaSettings, buildMediaRequest, generateMedia, mediaUsage, publicMediaSettings} from './helpers/media-extensions.mjs';
import {novelaiUsage, novelaiOutput} from './helpers/media-extensions.mjs';

function profile(extra = {}) {
  return validateMediaSettings({profiles: [{id:'novelai', name:'NovelAI', protocol:'novelai-image',
    baseUrl:'https://image.novelai.net', model:'nai-diffusion-5-full-medium', ...extra}]}).profiles[0];
}

test('NAI5 Medium uses distilled model and fixes incompatible options', () => {
  const p = profile({params:{steps:32, sampler:'other', cfg_rescale:1, n_samples:5, scale:6, negative_prompt:'custom'}});
  const request = buildMediaRequest(p, {prompt:'forest', negative:'user negative', width:1216, height:832, seed:0x100000001});
  assert.equal(request.url, 'https://image.novelai.net/ai/generate-image-stream');
  assert.equal(request.body.model, 'nai-diffusion-5-full-medium');
  const parameters = request.body.parameters;
  assert.equal(parameters.steps, 14);
  assert.equal(parameters.sampler, 'k_euler_ancestral');
  assert.equal(parameters.scale, 6);
  assert.equal(parameters.n_samples, 1);
  assert.equal(parameters.seed, 1);
  assert.equal(parameters.stream, 'sse');
  assert.equal(parameters.cfg_rescale, undefined);
  assert.equal(parameters.v4_prompt.caption.base_caption, 'forest');
  assert.equal(parameters.v4_negative_prompt.caption.base_caption, parameters.negative_prompt);
  assert(!JSON.stringify(parameters).includes('user negative'));
  assert.throws(() => buildMediaRequest(p, {prompt:'test', width:1280,height:720}), /64/);
  assert.throws(() => buildMediaRequest(p, {prompt:'test',reference:'image'}), /参考/);
  assert.equal(buildMediaRequest(profile({model:'nai-diffusion-5-full'}), {prompt:'test'}).body.parameters.steps, 23);
});

test('NovelAI quota retains exact values and distinguishes unavailable allowance', () => {
  const usage = novelaiUsage({trainingStepsLeft:{fixedTrainingStepsLeft:8298,purchasedTrainingSteps:7},
    usage:{percent:125,purchasedPercent:30,isNegative:true,timeUntilNextPercent:7888},secret:'private'});
  assert.deepEqual(usage.anlas,{subscription:8298,purchased:7,total:8305});
  assert.deepEqual(usage.v5,{remainingPercent:125,purchasedPercent:30,overdrawn:true,secondsPerPercent:7888});
  assert.equal(novelaiUsage({}).v5,null);
  assert.equal(novelaiUsage({}).anlas.total,null);
  assert(!JSON.stringify(usage).includes('private'));
});

test('NovelAI SSE handles chunking, terminal errors and account authentication', async () => {
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(8)]);
  const server=createServer(async (req,res) => {
    assert.equal(req.headers.authorization,'Bearer synthetic-novelai-token');
    if(req.url==='/user/subscription') {
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({trainingStepsLeft:{fixedTrainingStepsLeft:100,purchasedTrainingSteps:0},usage:{percent:91}}));
      return;
    }
    let body='';for await(const chunk of req)body+=chunk;
    assert.equal(JSON.parse(body).parameters.stream,'sse');
    res.setHeader('Content-Type','text/event-stream');
    res.write(': comment\r\n\r\ndata: {"event_type":"intermediate"}\r\n\r\n');
    const final='data: '+JSON.stringify({event_type:'final',image:png.toString('base64')})+'\r\n\r\n';
    res.write(final.slice(0,18));res.end(final.slice(18));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const p=profile({baseUrl:'http://127.0.0.1:'+server.address().port,apiKey:'synthetic-novelai-token'});
    assert.equal(p.accountBaseUrl,p.baseUrl);
    assert.deepEqual((await generateMedia(p,{prompt:'forest'})).bytes,png);
    assert.equal((await mediaUsage(p)).v5.remainingPercent,91);
    assert(!JSON.stringify(publicMediaSettings({profiles:[p]})).includes('synthetic-novelai-token'));
    assert.throws(()=>novelaiOutput({bytes:Buffer.from('event: error\ndata: {"message":"private-server-details"}\n\n'),mime:'text/event-stream'}),error=>!error.message.includes('private-server-details'));
    assert.throws(()=>novelaiOutput({bytes:Buffer.from('data: {"event_type":"intermediate"}\n\n'),mime:'text/event-stream'}),/完整图像/);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
