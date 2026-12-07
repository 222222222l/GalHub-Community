import {createPlugins, MEDIA_TRIM_CAPABILITY} from './plugins.mjs';
import {installedReleases} from './market-versions.mjs';
import {createCommunityReader,communityEndpoint} from './community.mjs';
import {createCommunityPublisher,pilotApi} from './community-publish.mjs';
import {streamAsset} from './asset-stream.mjs';
import {configureMechanics,changeAssetEditNode} from './engine.mjs';
import {createImmersive} from './immersive.mjs';
import {createImageModelManager} from './image-model.mjs';
import {createSimpleModelAudit} from './simple-model-audit.mjs';
import {saveEditedImage,adoptImageCandidate} from './engine.mjs';
import {saveTrimmedMedia} from './engine.mjs';
import {defaultWorkflow,SPECIAL_WORKFLOW_ROLES} from '../web/workflow-selection.mjs';
import {validateSystemPrompts} from './system-prompts.mjs';
import {validateModelRouting} from './model-routing.mjs';
import {restoreImmersivePlayerInputs,restoreFullVariantStageAssets} from './engine.mjs';
import {writeSceneSequence} from './engine.mjs';
import {configureCharacterMedia} from './engine.mjs';
import {compileImageLayout,detectImageLayout} from './image-layout.mjs';
import {createWebgalApi} from './webgal-api.mjs';
import {createWebgalBuilds} from './webgal-builds.mjs';
import {createGameExports} from './game-exports.mjs';
import {saveEpisode,freezeEpisode} from './engine.mjs';
import {checkEpisode,frozenEpisode} from './episodes.mjs';
import {scriptSkillBundle} from './script-skill.mjs';
import {analyzeScript} from './script-import.mjs';
import {validateScript,exportScript,scriptSummary} from './script-format.mjs';
import {importScript,createProjectFromScript} from './engine.mjs';
import {createAuth,permitted,editorSettings,editorWorkflow} from './auth.mjs';
import {persistPsd,PSD_LIMIT} from './live2d.mjs';
import {saveLive2DModel} from './engine.mjs';
import {prepareUIGeneration} from './ui-generation.mjs';
import {configureDialogueStyle,configureUITemplates,manageStory,removeProjectAsset,archiveLive2DModel} from './engine.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {availableStudioTools,createStudioTools} from './studio-tools.mjs';
import { randomBytes } from 'node:crypto';
import { Store } from './store.mjs';
import {connectionKey} from './util.mjs';
import {updateProject} from './engine.mjs';
import { AppError, assert, text, endpoint, hash, MIME, MEDIA_KINDS, redact } from './util.mjs';
import {translateVoice} from './voice-translation.mjs';
import {saveDialogueTexts,bindLineAudio,saveAudioRegion} from './engine.mjs';
import { validateLlmOptions, publicLlmOptions, validateMediaSettings, publicMediaSettings, mediaWorkflows, mediaUsage, discoverPi, generate, PROVIDERS } from './providers.mjs';
import { EXAMPLE, createProject, viewProject, batchStory, updateStoryGraph, updateAssetMetadata, getSession, projectState, advance, forkSession, restructureShots, editTurn, addManualTurn, validateCharacters, appendEvent, attachCharacterPortrait } from './engine.mjs';
import { MediaQueue, validateWorkflow, comfyHealth, uploadReference, comfyConfigForKind } from './comfy.mjs';
import {workflowReferences} from './reference-inputs.mjs';
import {updateWorkflowLora} from './workflow-lora.mjs';
import { exportHtml } from './export.mjs';
import {validateGameUI} from './game-ui.mjs';
import { generateWorldBook, validateWorldBook, worldInitialState, retrieveWorldBook, WORLD_BOOK_SKILL } from './worldbook.mjs';
import { ensureBuiltinWorkflows, workflowConfiguration, updateWorkflowControls, BUILTIN_WORKFLOWS } from './builtin-workflows.mjs';
import { assetLibrary } from './assets.mjs';
import {registerLibraryAsset,saveAssetChapter} from './library.mjs';
import { saveVoiceVolume, configureAudioVolume, saveSceneEffects, composeStage, configureGameUI, attachUIAsset, bindDialogueVoice, attachDialogueVoice } from './engine.mjs';
import {inspectPngAlpha,decodeRgbaPng,encodeRgbaPng,cropRgba} from './png-alpha.mjs';
import {UI_SLOTS} from '../web/ui-config.mjs';
import { workspaceOptions } from './workspace.mjs';
import { fontLibrary, fontBytes, importFont, updateFont } from './fonts.mjs';
import { exportOriginalProject } from './project-export.mjs';
import { projectSummary, manageProject, restoreProject, duplicateProject, copyProjectAssets } from './engine.mjs';
import { PACKAGE_LIMIT, exportProjectPackage, inspectProjectPackage, installPackageResources } from './project-package.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// GAL_STUDIO_ALLOWED_HOSTS: comma-separated extra hosts (e.g. a Tailscale
// MagicDNS name) allowed in the Host/Origin checks, for Tailscale Serve
// forwarding that preserves the original Host. Default: off (loopback only).
const allowedHosts = (process.env.GAL_STUDIO_ALLOWED_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean);
const isAllowedHost = host => /^(127\.0\.0\.1|localhost|\[::1])(:\d+)?$/.test(host) || typeof GALHUB_PERSONAL === 'undefined' && allowedHosts.some(h => host === h || host.startsWith(h + ':'));

export async function createApp({ dataDir = process.env.GAL_STUDIO_DATA_DIR || join(appRoot, '.data'), authDir = dataDir, exportDir=join(dataDir,'exports'), seedExample = true, worldbookGenerator = generateWorldBook, studioRunner, immersiveGenerator } = {}) {
  const store = new Store(dataDir); await store.init(); const auth=await createAuth(new Store(authDir),{legacyRoot:store.root});
  const builds=createWebgalBuilds(store),webgalApi=createWebgalApi(store,builds);
  const gameExports=createGameExports(store,{outputDir:exportDir});
  const apiUrl=process.env.GALHUB_COMMUNITY_API_URL ?? pilotApi;
  const community=createCommunityReader({apiUrl});
  const studioCommunityUrl=apiUrl?new URL('/studio',communityEndpoint(apiUrl)):null;
  const publishCommunity=createCommunityPublisher({store,authDir,gameExports,apiUrl});
  const defaultConfig = { provider:'demo', baseUrl:'https://api.openai.com/v1', model:'', apiKey:'', piCli:'', piProvider:'', piModel:'', agent:{enabled:true}, timeoutMs:180000, maxTokens:4096, comfy:{baseUrl:'http://127.0.0.1:8188', apiKey:'', concurrency:1, pollMs:1200, timeoutMs:600000, autoGenerate:false, assignments:{}, references:{}} };
  const existingSettings = await store.readJson(join(store.root, 'settings.json'), null);
  const plugins = store.plugins = await createPlugins(store, {legacySettings: existingSettings});
  let settings = existingSettings || defaultConfig;
  settings = {...defaultConfig,...settings,comfy:{...defaultConfig.comfy,...settings.comfy}};
  await ensureBuiltinWorkflows(store);
  settings.agent = { enabled: settings.agent?.enabled !== false, researchEnabled:settings.agent?.researchEnabled===true,unlimited:settings.agent?.unlimited===true,retryAttempts:settings.agent?.retryAttempts??3 };
  settings.promptEnhancer??={};
  if (!settings.builtinWorkflowsInitialized) {
    settings.comfy.assignments ||= {};
    for(const w of BUILTIN_WORKFLOWS) if(!settings.comfy.assignments[w.kind]) settings.comfy.assignments[w.kind]=w.id;
    settings.builtinWorkflowsInitialized=true;
  }
  settings.comfy.assignments.ui ||= 'builtin-qwen-image21-ui';
  // Existing workspaces gain the SFX preset without replacing a user's selection.
  settings.comfy.assignments.sfx ||= 'builtin-stable-audio3-medium';
  settings.comfy.assignments.voice ||= 'builtin-irodori-anime-voice';
  settings.media ||= {profiles:[],assignments:{}};
  await store.atomic(join(store.root,'settings.json'),settings);
  const publicSettings = (piInfo={}) => ({ ...settings,apiProvider:settings.apiProvider||(!['pi','demo'].includes(settings.provider)?settings.provider:'openai-chat'),piLocalModel:piInfo.localDefault,piFound:!!piInfo.cli, llmOptions:publicLlmOptions(settings.llmOptions),media:publicMediaSettings(settings.media), apiKey: undefined, hasApiKey: !!connectionKey(settings,'GAL_STUDIO_API_KEY'), comfy: { ...settings.comfy, apiKey: undefined, hasApiKey: !!connectionKey(settings.comfy,'GAL_STUDIO_COMFY_KEY') } });
  for(const project of await store.list('projects')){
    await restoreImmersivePlayerInputs(store,project.id);
    await restoreFullVariantStageAssets(store,project);
  }
  const queue = new MediaQueue(store, () => settings, {plugins}); await queue.init();
  const imageModel=await createImageModelManager(store,()=>settings);
  const modelAudit=await createSimpleModelAudit({store,imageModel,getSettings:()=>settings});
  const immersive=await createImmersive({store,queue,getSettings:()=>settings,generateFn:immersiveGenerator,warmModels:modelAudit.warm});
  function projectMcp(){
    const api=plugins.implementation('project-mcp');
    assert(api?.createProjectMcp,'请在工坊安装并启用「项目 MCP 接入」插件',409);
    return api.createProjectMcp({store,authDir,auth,plugins,assert,tools:()=>availableStudioTools(queue),
      executor:context=>createStudioTools({store,queue,builds,gameExports,immersive,getSettings:()=>settings,...context})});
  }
  let assistant;
  function getAssistant() {
    const plugin=plugins.implementation('studio-assistant');
    assert(plugin?.createStudioAgent,'请先安装制作助手插件',409);
    assistant ??= plugin.createStudioAgent({store,queue,builds,gameExports,immersive,getSettings:()=>settings,runner:studioRunner,
      services:()=>import('./studio-services.mjs')}).catch(error=>{assistant=undefined;throw error;});
    return assistant;
  }
  const studioAgent = {stop:()=>assistant?.then(a=>a.stop()),wait:()=>assistant?.then(a=>a.wait())};

  if (seedExample && !(await store.list('projects')).length) await createProject(store, EXAMPLE);
  const previews=new Map();
  async function jsonBody(req, limit = 34 * 1024 * 1024) { let size = 0; const chunks = []; for await (const chunk of req) { size += chunk.length; assert(size <= limit, '请求体过大', 413); chunks.push(chunk); } try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new AppError('请求不是有效 JSON'); } }
  const send = (res, data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  async function saveSettings(input,includePi) {
    return store.lock('settings', async () => {
      const next = structuredClone(settings);
      if(input.systemPrompts!==undefined)next.systemPrompts=validateSystemPrompts(input.systemPrompts,settings.systemPrompts);
      if(input.modelRouting!==undefined)next.modelRouting=validateModelRouting(input.modelRouting,settings.modelRouting);
      if(input.llmOptions!==undefined)next.llmOptions=validateLlmOptions(input.llmOptions,settings.llmOptions);
      if(input.media !== undefined) next.media=validateMediaSettings(input.media,settings.media,plugins.mediaAdapters());
      if(input.modelDownloadSource!==undefined){
        assert(['modelscope','huggingface'].includes(input.modelDownloadSource),'模型下载源无效');
        next.modelDownloadSource=input.modelDownloadSource;
      }
      if (input.promptEnhancer !== undefined) {
        assert(typeof input.promptEnhancer?.enabled === 'boolean', '自动润色开关必须是布尔值');
        if(input.promptEnhancer.enabled) assert(plugins.has('prompt.enhance'),'请先安装素材提示词润色插件',409);
        next.promptEnhancer.enabled = input.promptEnhancer.enabled;
      }
      if(input.agent!==undefined){assert(typeof input.agent?.enabled==='boolean','模型工具权限必须是布尔值');if(input.agent.retryAttempts!==undefined)assert(Number.isInteger(input.agent.retryAttempts)&&input.agent.retryAttempts>=0&&input.agent.retryAttempts<=8,'后台重试次数应为 0–8');if(input.agent.unlimited!==undefined)assert(typeof input.agent.unlimited==='boolean','上限测试开关必须是布尔值');if(input.agent.researchEnabled!==undefined)assert(typeof input.agent.researchEnabled==='boolean','联网权限必须是布尔值');next.agent={...next.agent,enabled:input.agent.enabled,...(input.agent.retryAttempts!==undefined?{retryAttempts:input.agent.retryAttempts}:{}),...(input.agent.unlimited!==undefined?{unlimited:input.agent.unlimited}:{}),...(input.agent.researchEnabled!==undefined?{researchEnabled:input.agent.researchEnabled}:{})};}
      for (const key of ['provider', 'baseUrl', 'model', 'piCli', 'piProvider', 'piModel']) if (input[key] !== undefined) next[key] = text(input[key], key, 3000, true);
      if(input.piMode!==undefined){assert(['inherit','model'].includes(input.piMode),'pi 模式无效');next.piMode=input.piMode;}
      if(input.apiProvider!==undefined){assert(['openai-chat','openai-responses','anthropic','gemini'].includes(input.apiProvider),'独立 API 协议无效');next.apiProvider=input.apiProvider;}
      if(input.provider!==undefined&&!['pi','demo'].includes(input.provider))next.apiProvider=input.provider;
      assert(PROVIDERS.includes(next.provider), '模型协议无效'); if (next.baseUrl) next.baseUrl = endpoint(next.baseUrl);
      for(const [feature,route] of Object.entries(next.modelRouting||{})){
        if(route.transport==='api'){const protocol=next.apiProvider||(!['pi','demo'].includes(next.provider)?next.provider:'openai-chat');assert(next.baseUrl&&(feature!=='assistant'||protocol==='openai-chat'),'功能指定 API 模型需要独立 API 地址；制作助手需要 OpenAI Chat');}
        if(input.modelRouting?.[feature]?.transport==='pi')assert((await discoverPi(next.piCli)).models.some(m=>m.provider===route.provider&&m.model===route.model),'模型不在本机 pi 配置中');
      }
      for (const key of ['timeoutMs', 'maxTokens']) if (input[key] !== undefined) { assert(Number.isInteger(input[key]) && input[key] >= (key === 'maxTokens' ? 256 : 1000) && input[key] <= (key === 'maxTokens' ? 32768 : 600000), '无效的 ' + key); next[key] = input[key]; }
      if (input.apiKey) { next.apiKey = text(input.apiKey, 'API Key', 5000); next.apiKeyConfigured = true; } if (input.clearApiKey) { next.apiKey = ''; next.apiKeyConfigured = true; }
      if (input.comfy) {
        const c = input.comfy; if(c.voiceBaseUrl!==undefined)next.comfy.voiceBaseUrl=c.voiceBaseUrl?endpoint(c.voiceBaseUrl):''; if (c.baseUrl !== undefined) next.comfy.baseUrl = endpoint(c.baseUrl);
        if (c.apiKey) { next.comfy.apiKey = text(c.apiKey, 'Comfy Key', 5000); next.comfy.apiKeyConfigured = true; } if (c.clearApiKey) { next.comfy.apiKey = ''; next.comfy.apiKeyConfigured = true; }
        if (c.concurrency !== undefined) { assert(Number.isInteger(c.concurrency) && c.concurrency >= 1 && c.concurrency <= 4, '并发数应为1–4'); next.comfy.concurrency = c.concurrency; }
        if (c.autoGenerate !== undefined) next.comfy.autoGenerate = c.autoGenerate === true;
        for (const key of ['assignments','references']) if(c[key]){const values={...next.comfy[key]};for(const kind of [...MEDIA_KINDS,...(key==='assignments'?SPECIAL_WORKFLOW_ROLES:[])]){if(!Object.hasOwn(c[key],kind))continue;values[kind]=text(c[key][kind]||'',kind,500,true);if(key==='assignments'&&values[kind]){if(values[kind].startsWith('api-'))assert(mediaWorkflows(next.media,plugins.mediaAdapters()).some(w=>w.id===values[kind]),'默认工作流不存在');else await store.get('workflows',values[kind]);}}next.comfy[key]=values;}
      }
      await store.atomic(join(store.root, 'settings.json'), next); settings = next; queue.pump(); return publicSettings(includePi?await discoverPi(settings.piCli):{});
    });
  }
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'; object-src 'none'");
    try {
      const host = req.headers.host || ''; assert(isAllowedHost(host), '只允许本地访问', 403);
      const url = new URL(req.url, 'http://' + host), path = url.pathname, method = req.method;
      if(path==='/'&&studioCommunityUrl){
        const policy=res.getHeader('Content-Security-Policy');
        res.setHeader('Content-Security-Policy',policy.replace("frame-src 'self'","frame-src "+studioCommunityUrl.origin+" 'self'"));
      }
      if (req.headers.origin) assert(req.headers.origin === 'http://' + host || req.headers.origin === 'https://' + host, '不允许跨来源请求', 403);
      res.setHeader('Cache-Control','no-store');res.setHeader('Vary','Cookie');
      // Skin and static brand marks hold only presentation assets and are shared with login and viewer pages.
      const authFiles={'/login':['login.html','text/html'],'/login.mjs':['login.mjs','text/javascript'],'/auth.css':['auth.css','text/css'],'/skin-boot.js':['skin-boot.js','text/javascript'],'/skins.mjs':['skins.mjs','text/javascript'],'/favicon.svg':['favicon.svg','image/svg+xml'],'/brand-icon.png':['brand-icon.png','image/png'],'/brand-emblem.png':['brand-emblem.png','image/png'],'/brand-logo.png':['brand-logo.png','image/png']};
      Object.assign(authFiles,{'/community':['community.html','text/html'],'/community.css':['community.css','text/css'],'/community.mjs':['community.mjs','text/javascript'],'/community-account.mjs':['community-account.mjs','text/javascript'],'/community-password.mjs':['community-password.mjs','text/javascript'],'/community-upload.mjs':['community-upload.mjs','text/javascript'],'/community-plugin-upload.mjs':['community-plugin-upload.mjs','text/javascript']});
      const languagePacks = {ja:'locale-ja','zh-TW':'locale-zh-tw',ko:'locale-ko'};
      if (method === 'GET' && path === '/ui-languages') {
        return send(res,Object.keys(languagePacks).filter(code => plugins.asset(languagePacks[code],'messages.json')));
      }
      const languageRoute = /^\/ui-languages\/(ja|zh-TW|ko)\.json$/.exec(path);
      if (method === 'GET' && languageRoute) {
        const bytes = plugins.asset(languagePacks[languageRoute[1]],'messages.json');
        assert(bytes,'语言包未启用',404);
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'});
        return res.end(bytes);
      }
      Object.assign(authFiles,{
        '/ui-text.mjs':['ui-text.mjs','text/javascript'], '/ui-locale.mjs':['ui-locale.mjs','text/javascript'],
        '/studio-en.json':['studio-en.json','application/json'], '/community-en.json':['community-en.json','application/json'],
        '/community-ja.json':['community-ja.json','application/json']
      });
      const coverRoute=path.match(/^\/api\/community\/covers\/([a-f0-9]{32})\/([a-f0-9]{32})$/);
      if(method==='GET'&&coverRoute){const bytes=await community.cover(coverRoute[1],coverRoute[2]);assert(bytes,'没有公开封面',404);res.writeHead(200,{'Content-Type':'image/jpeg'});return res.end(bytes);}
      if(method==='GET'&&path==='/api/community/games')return send(res,await community.list({query:url.searchParams.get('q'),genre:url.searchParams.get('genre'),sort:url.searchParams.get('sort'),limit:Number(url.searchParams.get('limit')||24),cursor:url.searchParams.get('cursor')}));
      if(method==='GET'&&path==='/api/community/plugins')return send(res,await community.listPlugins(url.searchParams));
      const pluginDownload=path.match(/^\/api\/community\/plugins\/([a-f0-9]{32})\/([a-f0-9]{32})\/download$/);
      if(method==='GET'&&pluginDownload){const item=await community.downloadPlugin(...pluginDownload.slice(1));assert(item,'插件未公开',404);res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${item.filename}"`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"});return res.end(item.bytes);}
      if(method==='GET'&&authFiles[path]){const [file,mime]=authFiles[path];res.writeHead(200,{'Content-Type':mime==='image/png'?mime:mime+'; charset=utf-8'});return res.end(await readFile(join(appRoot,'web',file)));}
      if(path==='/api/auth/login'&&method==='POST'){
        assert(!req.headers['sec-fetch-site']||['same-origin','none'].includes(req.headers['sec-fetch-site']),'不允许跨来源登录',403);
        return send(res,await auth.login(req,res,await jsonBody(req,2048)));
      }
      if (typeof GALHUB_PERSONAL !== 'undefined' && /^\/(?:access(?:\.html|\.mjs)?|viewer(?:\.html|\.mjs)?|api\/(?:auth\/(?:tokens|admin)|viewer)(?:\/.*)?)$/.test(path))
        return send(res,{error:'资源不存在'},404);
      if(path==='/api/project-mcp/rpc'&&method==='POST'){
        assert(['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress),'仅允许本机 MCP 客户端',403);
        assert(!req.headers.origin,'MCP 桥接接口仅供本机程序使用',403);
        const controller=new AbortController();
        res.once('close',()=>controller.abort());
        const body=await jsonBody(req,256*1024);
        return send(res,await projectMcp().request(req.headers.authorization,body,controller.signal));
      }
      const user=auth.current(req);
      if(!user&&method==='GET'&&['/','/viewer','/access'].includes(path)){res.writeHead(303,{Location:'/login'});return res.end();}
      assert(user,'请先使用访问 Token 登录',401);
      const token=user.csrf;
      assert(permitted(user.role,path,method),'当前身份无权执行此操作',403);
      if(user.role==='viewer'&&path==='/'){res.writeHead(303,{Location:'/viewer'});return res.end();}
      if (path.startsWith('/api/') && !['GET', 'HEAD'].includes(method)) assert(req.headers['x-studio-token'] === token, '会话令牌无效，请刷新页面', 403);
      const mcpSettings=/^\/api\/projects\/([a-zA-Z0-9_-]+)\/mcp-grants(?:\/(config|[a-f0-9-]+))?$/.exec(path);
      if(mcpSettings){
        assert(user.role==='admin','需要管理员管理外部 Agent 连接',403);
        const service=projectMcp(), [,projectId,grantId]=mcpSettings;
        if(grantId==='config'){
          const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&
            /^(?:127\.0\.0\.1|\[::1\]|(?:[a-z0-9-]+\.)*localhost)(?::\d+)?$/i.test(req.headers.host||'');
          if(!local&&method==='GET')return send(res,{clients:{}});
          assert(local,'请在工作台主机本地打开设置以自动配置客户端',403);
          assert(service.configure,'请更新项目 MCP 插件',409);
          if(method==='GET')return send(res,await service.configure(projectId,user));
          if(method==='POST')return send(res,await service.configure(projectId,user,await jsonBody(req,2048)));
          assert(false,'不支持的配置操作',405);
        }
        if(method==='GET'&&!grantId)return send(res,{grants:await service.list(projectId,user)});
        if(method==='POST'&&!grantId)return send(res,await service.issue(projectId,user,await jsonBody(req,2048),req.socket.localPort),201);
        if(method==='DELETE'&&grantId)return send(res,await service.revoke(projectId,user,grantId));
        assert(false,'不支持的连接管理操作',405);
      }
      if(path==='/api/community/studio'&&method==='GET')return send(res,{url:studioCommunityUrl?.href||null});
      if(await webgalApi.handle({path,method,url,req,res,user,body:jsonBody,send}))return;
      if(path==='/api/models/simple-immersive'&&method==='GET')
        return send(res,await modelAudit.describe(url.searchParams.get('refresh')==='1',user.role==='admin'));
      if(path==='/api/models/simple-immersive/check'&&method==='POST'){
        assert(user.role==='admin','完整模型自检需要管理员权限',403);
        return send(res,await modelAudit.start(await jsonBody(req,1024)),202);
      }
      const modelRoute=path.match(/^\/api\/models\/qwen-image(?:\/(install|cancel|check))?$/);
      if(modelRoute){
        if(!modelRoute[1]&&method==='GET')return send(res,await imageModel.describe(user.role==='admin'));
        assert(modelRoute[1]&&method==='POST','不支持该方法',405);
        assert(user.role==='admin','模型管理需要管理员权限',403);
        return send(res,await imageModel.change(modelRoute[1],await jsonBody(req,1024)),202);
      }
      const immersiveRoute=path.match(/^\/api\/projects\/([a-zA-Z0-9_-]+)\/immersive(?:\/([a-f0-9]{64})(?:\/(cancel|media))?)?$/);
      if(immersiveRoute){
        const [,projectId,key,action]=immersiveRoute;await store.get('projects',projectId);
        if(method==='GET'&&!key&&url.searchParams.has('models'))return send(res,await immersive.models(url.searchParams.get('models')));
        if(method==='GET')return send(res,key?immersive.get(projectId,key,user):{requests:immersive.list(projectId,user)});
        assert(method==='POST','不支持该方法',405);
        if(action==='cancel')return send(res,await immersive.cancel(projectId,key,user));
        if(action==='media')return send(res,await immersive.retryMedia(projectId,key,user),202);
        assert(!key,'不支持该操作',405);
        return send(res,await immersive.start(projectId,await jsonBody(req),user,()=>{assert(auth.current(req)?.tokenId===user.tokenId,'登录会话已失效，请重新登录',401);}),202);
      }
      if(path==='/api/gameplay-player.mjs' && method==='GET'){
        const source=plugins.gameplayPlayer(url.searchParams.get('capability'),url.searchParams.get('version'));
        assert(source,'玩法运行包未安装',404);
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
        return res.end('export default '+source);
      }
      const pluginCatalog = () => plugins.describe(queue.jobs.values(), user.role === 'admin');
      const marketOrigin=studioCommunityUrl?.origin;
      const marketUpdates=async()=>installedReleases(pluginCatalog().plugins,await community.feed(),marketOrigin===pilotApi,marketOrigin);
      if(path==='/api/plugins/market-updates' && method==='GET')return send(res,{updates:await marketUpdates()});
      if(path==='/api/plugins/market-version' && method==='POST'){
        assert(user.role==='admin','需要管理员权限',403);
        const body=await jsonBody(req,70*1024*1024),id=body.pluginId;
        assert(typeof id==='string' && /^[a-z0-9-]{2,48}$/.test(id) && body.confirmed===true,'请确认所选插件版本');
        let item,bundle;
        if(!body.restore&&!body.builtin){
          item=await community.edition(body.listing,body.edition);
          assert(item && item.pluginId===id && item.sourceKind==='package' && item.sha256===body.sha256,'市场版本已改变，请刷新',409);
          const old=pluginCatalog().plugins.find(p=>p.id===id&&p.installed);
          if(old?.thirdParty&&!old.marketListing){
            const bound=(await marketUpdates()).find(row=>row.pluginId===id);
            assert(bound?.listing===item.id,'无法确认与已安装版本为同一发布者',409);
          }
          if(body.bundle===undefined){
            const download=await community.downloadPlugin(item.id,item.version);
            assert(download,'插件已撤回',409);
            bundle=new TextDecoder('utf-8',{fatal:true}).decode(download.bytes);
          }else bundle=body.bundle;
          assert(typeof bundle==='string'&&Buffer.byteLength(bundle)<=32*1024*1024,'无效插件包');
        }
        await plugins.switchEdition(id,{item,bundle,origin:marketOrigin,builtin:body.builtin,restore:body.restore,expected:body.expected,
          guard:async manifest=>{
            const protocols=new Set(manifest?.capabilities.map(c=>c.id.replace(/^media\./,'')));
            const active=[...queue.jobs.values()].some(j=>['queued','running'].includes(j.status) &&
              (j.plugin?.id===id || id==='prompt-enhancer'&&j.enhancePrompt || id==='live2d-studio'&&j.target==='live2d' ||
               j.apiProfile?.protocol && protocols.has(j.apiProfile.protocol)));
            assert(!active,'请等待使用该插件的任务结束',409);
            if(id==='studio-assistant'&&assistant)assert(!(await assistant).activeCount(),'制作助手有活动任务',409);
          }});
        if(id==='studio-assistant')assistant=undefined;
        return send(res,pluginCatalog());
      }
      if(path==='/api/plugins/import' &&method==='POST'){assert(user.role==='admin','需要管理员权限',403);await plugins.importCommunityBundle(await jsonBody(req,32*1024*1024));return send(res,pluginCatalog());}
      if (path === '/api/plugins' && method === 'GET') return send(res, pluginCatalog());
      const pluginEnabledRoute = path.match(/^\/api\/plugins\/([a-z0-9-]+)\/enabled$/);
      if (pluginEnabledRoute && method === 'PUT') {
        const body = await jsonBody(req, 1024);
        assert(body && typeof body === 'object' && !Array.isArray(body) &&
          Object.keys(body).every(key => key === 'enabled' || key === 'version'), '仅接受插件启用状态和版本');
        const id = pluginEnabledRoute[1];
        const beforeDisable = id === 'studio-assistant' ? async () => {
          if (assistant) assert(!(await assistant).activeCount(), '请等待制作任务结束后禁用', 409);
        } : undefined;
        await plugins.setEnabled(id, body.enabled, body.version, beforeDisable);
        return send(res, pluginCatalog());
      }
      const pluginWebRoute = path.match(/^\/api\/plugins\/([a-z0-9-]+)\/web\/([a-zA-Z0-9_-]+\.mjs)$/);
      if (pluginWebRoute && method === 'GET') {
        const source = plugins.webModule(pluginWebRoute[1], pluginWebRoute[2]);
        assert(source !== undefined, '插件浏览器模块未安装或不存在', 404);
        res.writeHead(200, {'Content-Type': 'text/javascript; charset=utf-8'});
        return res.end(source);
      }
      const pluginRoute = path.match(/^\/api\/plugins\/([a-z0-9-]+)$/);
      if (pluginRoute && ['PUT', 'DELETE'].includes(method)) {
        const descriptor=pluginCatalog().plugins.find(p=>p.id===pluginRoute[1]);
        const importFile=method==='PUT' && !descriptor?.thirdParty && !!descriptor?.sha256;
        const body = await jsonBody(req, importFile ? 32*1024*1024 : 1024);
        assert(body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).every(k => k === 'version' || importFile && k === 'bundle'), '仅接受目录中的插件和版本');
        await plugins.change(pluginRoute[1], method === 'PUT', body.version, body.bundle, async()=>{
          if (pluginRoute[1]==='studio-assistant' && assistant) assert(!(await assistant).activeCount(),'请等待制作任务结束后卸载',409);
        });
        if (pluginRoute[1]==='studio-assistant' && method==='DELETE') assistant=undefined;
        return send(res, pluginCatalog());
      }
      if(path.startsWith('/api/studio-agent/')) {
        const studioAgent = await getAssistant();
        if(path==='/api/studio-agent/info'&&method==='GET')return send(res,await studioAgent.info());
        if(path==='/api/studio-agent/chats'&&method==='GET')return send(res,await studioAgent.list(url.searchParams.get('projectId'),user));
        if(path==='/api/studio-agent/chats'&&method==='POST'){
          const body=await jsonBody(req,4096);
          return send(res,await plugins.admit('studio.assistant',()=>studioAgent.create(body,user)),201);
        }
        const chatRoute=path.match(/^\/api\/studio-agent\/chats\/([a-zA-Z0-9_-]+)(?:\/(messages|cancel|tool))?$/);
        if(chatRoute){
          const [,chatId,operation]=chatRoute;
          if(!operation&&method==='GET')return send(res,await studioAgent.get(chatId,user));
          if(operation==='cancel'&&method==='POST')return send(res,await studioAgent.cancel(chatId,user));
          if (['messages','tool'].includes(operation) && method==='POST') {
            const input=await jsonBody(req,120000);
            const chat=await studioAgent.get(chatId,user);
            return send(res,await plugins.use(chat.projectId,'studio.assistant',async()=>{
              const manager=await getAssistant();
              return manager.start(chatId,input,user,()=>{const live=auth.current(req);assert(live?.tokenId===user.tokenId,'登录会话已失效，请重新登录',401);},operation==='tool');
            }),202);
          }
          assert(false,'不支持该方法',405);
        }
      }
      if(path==='/api/auth/me'&&method==='GET')return send(res,{role:user.role,name:user.name,tokenId:user.tokenId,token});
      if(path==='/api/auth/logout'&&method==='POST'){auth.logout(req,res,user);return send(res,{ok:true});}
      if (typeof GALHUB_PERSONAL === 'undefined') {
        if(path==='/api/auth/tokens'&&method==='GET')return send(res,{tokens:auth.list(),storage:auth.storage()});
        if(path==='/api/auth/admin/rotate'&&method==='POST'){const body=await jsonBody(req,1024);assert(typeof body.expectedId==='string','需要当前管理员凭据 ID');return send(res,await auth.rotateAdmin(body.expectedId));}
        if(path==='/api/auth/tokens'&&method==='POST')return send(res,await auth.issue(await jsonBody(req,4096)),201);
        const revoke=path.match(/^\/api\/auth\/tokens\/([a-f0-9]{64})$/);
        if(revoke&&method==='DELETE')return send(res,await auth.revoke(revoke[1]));
        if(path==='/api/viewer/projects'&&method==='GET')return send(res,{projects:(await store.list('projects')).filter(p=>!p.archivedAt).map(p=>({id:p.id,title:p.title,sessions:p.sessions.filter(s=>!s.archivedAt).map(s=>({id:s.id,name:s.name}))}))});
        const playback=path.match(/^\/api\/viewer\/play\/([a-zA-Z0-9_-]+)$/);
        if(playback&&method==='GET'){
          const p=await store.get('projects',playback[1]);assert(!p.archivedAt,'作品已归档',404);
          const sid=url.searchParams.get('sessionId')||p.sessions.find(s=>!s.archivedAt)?.id;
          assert(p.sessions.some(s=>s.id===sid&&!s.archivedAt),'分支不存在',404);
          const html=await exportHtml(store,p,sid);
          res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; frame-src 'self' about:; connect-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'");
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);
        }
      }
      if (path === '/api/bootstrap' && method === 'GET') {
        const includePi=url.searchParams.get('pi')!=='skip'&&(user.role==='admin'||settings.piMode==='inherit'||Object.values(settings.modelRouting||{}).some(r=>r.transport==='pi-local'));
        const pi=includePi?await discoverPi(settings.piCli):{models:[]};
        const projects = (await store.list('projects')).map(projectSummary).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt.localeCompare(a.updatedAt));
        return send(res, { token, installedPlugins:plugins.installedPlugins(), access:{id:user.tokenId,role:user.role,name:user.name}, capabilities: { studioAgent:plugins.has('studio.assistant'),promptEnhancer:plugins.has('prompt.enhance'),portraitCrop:plugins.has('portrait.crop'), thirdPartyMedia:Object.keys(plugins.mediaAdapters()).length>0, videoLibrary:true, accessControl:typeof GALHUB_PERSONAL === 'undefined', dialogueOpacity: true, typography: true, gameUI: true, audioDuration: true, projectManagement: true, dialogueVoice: true, dialogueTools: true, textWorkspace: true, uiAuthoring: true, live2d:plugins.has('live2d.author'), live2dPlayback:true, worldbookTemplate:true,worldbookStaged:true,studioEditing:true,storyNodes:true,shotBoundaries:true,automaticCast:true,sceneEffects:true,mediaPrecision:true,unifiedSave:true,playbackControlsStyle:true }, storage: { id: hash(store.root), ...(user.role==='admin'?{path:store.root}:{}) }, settings: user.role==='admin'?publicSettings(pi):editorSettings({...settings,piLocalModel:pi?.localDefault}), projects, fonts: await fontLibrary(store), workflows: [...await store.list('workflows'),...mediaWorkflows(settings.media,plugins.mediaAdapters())].map(w=>user.role==='admin'?w:editorWorkflow(w)), ...(user.role==='admin'?{mediaProtocols:Object.fromEntries(Object.entries(plugins.mediaAdapters()).map(([id,a])=>[id,a.preset])),pi:{found:!!pi.cli,models:pi.models,localDefault:pi.localDefault,warning:pi.warning}}:{}) });
      }
      const previewRoute=path.match(/^\/preview\/([a-f0-9]{32})$/);
      if(previewRoute&&method==='GET'){
        const snapshot=previews.get(previewRoute[1]);assert(snapshot&&snapshot.expires>Date.now(),'预览已过期，请回到编辑器刷新预览',404);
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; connect-src 'none'; frame-src 'self' about:; frame-ancestors 'self'; form-action 'none'; base-uri 'none'");
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(snapshot.html);
      }
      const usageRoute = path.match(/^\/api\/media-profiles\/([a-zA-Z0-9_-]+)\/usage$/);
      if (usageRoute && method === 'GET') {
        const profile = settings.media.profiles.find(p => p.id === usageRoute[1]);
        assert(profile, '媒体 API 不存在', 404);
        return send(res, await mediaUsage(profile,{adapter:plugins.mediaAdapters()[profile.protocol]}));
      }
      if (path === '/api/settings' && method === 'PUT') return send(res, await saveSettings(await jsonBody(req),url.searchParams.get('pi')!=='skip'));
      if (path === '/api/test/comfy' && method === 'POST') return send(res, await comfyHealth(settings.comfy));
      if (path === '/api/test/llm' && method === 'POST') { const result = await generate(settings, '只回答一句简短中文，不调用任何工具。', '请回复：潮汐来信，连接成功。', { cwd: join(store.root, 'pi-run') }); return send(res, { ok: true, ...result }); }
      if (path === '/api/workflows' && method === 'POST') { const workflow = validateWorkflow(await jsonBody(req)); await store.put('workflows', workflow); return send(res, workflow, 201); }
      const referenceRoute=path.match(/^\/api\/workflows\/([a-zA-Z0-9_-]+)\/references$/);
      if(referenceRoute&&method==='GET'){const c=await workflowReferences(await store.get('workflows',referenceRoute[1]),settings.comfy);return send(res,user.role==='admin'?c:{maxCount:c.maxCount,mode:c.mode,source:c.source});}
      const workflowRoute=path.match(/^\/api\/workflows\/([a-zA-Z0-9_-]+)\/config$/);
      if(workflowRoute) {
        const workflowId=workflowRoute[1];
        if(method==='GET')return send(res,await workflowConfiguration(await store.get('workflows',workflowId),settings.comfy));
        assert(method==='PUT','不支持该方法',405);
        const body=await jsonBody(req);
        const result=await store.lock('workflow:'+workflowId,async()=>{
          let next=updateWorkflowControls(await store.get('workflows',workflowId),body.changes);
          if(body.lora!==undefined)next=updateWorkflowLora(next,body.lora);
          const check=await workflowConfiguration(next,settings.comfy);
          assert(check.ready,'工作流依赖未就绪：'+[...check.missingNodes,...check.issues].join('；'));
          await store.put('workflows',next);return check;
        });
        return send(res,result);
      }
      if(path==='/api/media/reference'&&method==='POST'){
        const body=await jsonBody(req),ext=extname(text(body.filename,'文件名',200)).toLowerCase();assert(['.png','.jpg','.jpeg','.webp'].includes(ext),'参考图格式无效');assert(typeof body.base64==='string'&&body.base64.length<=24*1024*1024,'参考图过大');const bytes=Buffer.from(body.base64,'base64');assert(bytes.length,'参考图为空');const filename=hash(bytes)+ext;await writeFile(join(store.root,'assets',filename),bytes);return send(res,{reference:filename});
      }
      if (path === '/api/comfy/reference' && method === 'POST') { const body = await jsonBody(req); assert(typeof body.base64 === 'string' && body.base64.length <= 24 * 1024 * 1024, '参考图过大'); return send(res, await uploadReference(comfyConfigForKind(settings.comfy,body.kind), text(body.filename, '文件名', 240), Buffer.from(body.base64, 'base64'),body.kind)); }
      if (['/api/project-import/inspect','/api/project-import'].includes(path) && method === 'POST') {
        let size=0;const chunks=[];
        for await(const chunk of req){size+=chunk.length;assert(size<=PACKAGE_LIMIT,'工程包超过 512 MiB',413);chunks.push(chunk);}
        const prepared=await inspectProjectPackage(store,Buffer.concat(chunks));
        if(path.endsWith('/inspect'))return send(res,prepared.summary);
        const title=text(url.searchParams.get('title')||prepared.project.title,'作品名',120);
        await installPackageResources(store,prepared);
        return send(res,await restoreProject(store,prepared.project,{title,extras:prepared.extras}),201);
      }
      if (path === '/api/projects' && method === 'POST') return send(res, await createProject(store, await jsonBody(req)), 201);
      if (path === '/api/jobs' && method === 'GET') return send(res, queue.list(url.searchParams.get('projectId')).map(j=>{if(user.role==='admin')return j;const {baseUrl,enhancer,enhancementInput,...visible}=j;return visible;}));
      if(path.startsWith('/api/scripts/')&&method==='POST'){
        const input=await jsonBody(req);
        if(path==='/api/scripts/inspect'){const script=validateScript(input.script);return send(res,{script,summary:scriptSummary(script)});}
        if(path==='/api/scripts/import')return send(res,await createProjectFromScript(store,input),201);
        if(path==='/api/scripts/analyze'){
          let config={...settings};
          if(input.piModel){const found=(await discoverPi(settings.piCli)).models.find(m=>m.model===input.piModel&&m.provider===input.piProvider);assert(found,'所选 pi 模型不在本机配置中');config={...config,provider:'pi',piModel:found.model,piProvider:found.provider};}
          const controller=new AbortController();res.once('close',()=>{if(!res.writableEnded)controller.abort();});
          return send(res,await analyzeScript(input.text,config,{cwd:join(store.root,'pi-run'),signal:controller.signal}));
        }
      }
      if(path==='/api/script-skill'&&method==='GET')return send(res,await scriptSkillBundle());
      if (path === '/api/assets' && method === 'GET') return send(res, await assetLibrary(store));
      if(path==='/api/media-edit/capabilities'&&method==='GET')return send(res,await plugins.runProcessor(MEDIA_TRIM_CAPABILITY, processor=>processor.capabilities()));
      if (path === '/api/fonts' && method === 'GET') return send(res, { fonts: await fontLibrary(store) });
      if (path === '/api/fonts' && method === 'POST') return send(res, await importFont(store, await jsonBody(req)), 201);
      const fontRoute = path.match(/^\/api\/fonts\/([a-z0-9_-]{1,80})$/);
      if (fontRoute && method === 'PUT') return send(res, await updateFont(store, fontRoute[1], await jsonBody(req)));
      const fontFileRoute = path.match(/^\/fonts\/([a-z0-9_-]{1,80})$/);
      if (fontFileRoute && method === 'GET') {
        const font = (await fontLibrary(store)).find(f => f.id === fontFileRoute[1]);
        const bytes = await fontBytes(store, font);
        res.writeHead(200, { 'Content-Type': font.mime, 'Cache-Control': 'no-store' }); return res.end(bytes);
      }
      const jobRoute = path.match(/^\/api\/jobs\/([a-zA-Z0-9_-]+)\/(retry|cancel)$/);
      if (jobRoute && method === 'POST') { const input=await jsonBody(req);const job = await queue[jobRoute[2]](jobRoute[1],{durationSeconds:input?.durationSeconds}); return send(res, { id: job.id, status: job.status }); }
      if (path === '/api/live2d/health' || /^\/api\/projects\/[\w-]+\/live2d-(upload|generate|save)$/.test(path)) {
        assert(plugins.has('live2d.author'),'请先安装 Live2D 动态立绘制作插件',409);
      }
      if(path==='/api/live2d/health'&&method==='GET')return send(res,await queue.seeThroughHealth());
      const l2upload=path.match(/^\/api\/projects\/([a-zA-Z0-9_-]+)\/live2d-upload$/);
      if(l2upload&&method==='POST'){
        await store.get('projects',l2upload[1]);
        const isSource=url.searchParams.get('source')==='1',limit=isSource?18*1024*1024:PSD_LIMIT;
        let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;assert(size<=limit,'文件超过大小限制',413);chunks.push(chunk);}
        const bytes=Buffer.concat(chunks);
        if(!isSource)return send(res,await plugins.use(l2upload[1],'live2d.author',()=>persistPsd(store,bytes)),201);
        const ext=extname(url.searchParams.get('name')||'').toLowerCase();assert(['.png','.jpg','.jpeg','.webp'].includes(ext)&&size>12,'请选择 PNG / JPEG / WebP 图片');
        const valid=ext==='.png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==='.webp'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP':bytes[0]===255&&bytes[1]===216;
        assert(valid,'图片格式与文件内容不符');const digest=hash(bytes),filename=digest+ext;
        await plugins.use(l2upload[1],'live2d.author',()=>writeFile(join(store.root,'assets',filename),bytes));return send(res,{filename,mime:MIME[ext],bytes:size,url:'/assets/'+filename,hash:digest},201);
      }
      const route = path.match(/^\/api\/projects\/([a-zA-Z0-9_-]+)(?:\/(.*))?$/);
      if (route) {
        const projectId = route[1], action = route[2] || '';
        if(['community/submit','community/status','community/withdraw'].includes(action) && method==='POST'){
          assert(user.role==='admin','需要工作台所有者身份',403);
          return send(res,await publishCommunity(action.slice(10),await store.get('projects',projectId),user.tokenId,await jsonBody(req,8192)));
        }
        if(['game-export','game-export-cancel','game-export-download','game-export-options'].includes(action)){
          const project=await store.get('projects',projectId),owner=user.tokenId;
          if(action==='game-export-options'&&method==='GET')return send(res,await gameExports.capabilities());
          if(action==='game-export'&&method==='GET')return send(res,url.searchParams.get('id')?await gameExports.get(url.searchParams.get('id'),projectId,owner):await gameExports.list(projectId,owner));
          if(action==='game-export'&&method==='POST')return send(res,await gameExports.start(project,owner,await jsonBody(req,4096)),202);
          if(action==='game-export-cancel'&&method==='POST')return send(res,await gameExports.cancel((await jsonBody(req,4096)).id,projectId,owner));
          if(action==='game-export-download'&&method==='GET'){
            const {task,bytes}=await gameExports.download(url.searchParams.get('id'),projectId,owner);
            res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; frame-src 'self' about:; connect-src 'none'; frame-ancestors 'none'");
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':bytes.length,'Content-Disposition':"attachment; filename=game.html; filename*=UTF-8''"+encodeURIComponent(task.filename),'X-Studio-Revision':String(task.revision)});return res.end(bytes);
          }
          assert(false,'不支持的导出操作',405);
        }
        if (method === 'GET') {
          const p = await store.get('projects', projectId);
          if (!action) return send(res, viewProject(p));
          if(action==='script-export'){res.setHeader('Content-Disposition','attachment; filename="script.json"');return send(res,exportScript(p));}
          if (action === 'export-package') { const bytes=await exportProjectPackage(store,p);res.writeHead(200,{'Content-Type':'application/gzip','Content-Disposition':"attachment; filename=project.galgame; filename*=UTF-8''"+encodeURIComponent(p.title+'.galgame'),'Content-Length':bytes.length,'Cache-Control':'no-store'});return res.end(bytes); }
          if (action === 'export-original') { const zip = await exportOriginalProject(store,p,url.searchParams.get('sessionId')); res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="project-'+encodeURIComponent(p.title)+'.zip"','Content-Length':zip.length}); return res.end(zip); }
          if (action === 'backup') { res.setHeader('Content-Disposition', 'attachment; filename="project-' + projectId + '.json"'); return send(res, p); }
          if (action === 'export') { const html = await exportHtml(store, p, url.searchParams.get('sessionId')); res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; frame-src 'self' about:; connect-src 'none'; frame-ancestors 'none'"); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': 'attachment; filename="novel-' + projectId + '.html"' }); return res.end(html); }
        }
        assert(method==='POST'||method==='PUT'&&!action,'不支持该方法',405);
        const input = await jsonBody(req);
        if(action==='script-inspect'){const script=validateScript(input.script);return send(res,{script,summary:scriptSummary(script)});}
        if(action==='script-analyze'){
          await store.get('projects',projectId);
          let config={...settings};
          if(input.piModel){const found=(await discoverPi(settings.piCli)).models.find(m=>m.model===input.piModel&&m.provider===input.piProvider);assert(found,'所选 pi 模型不在本机配置中');config={...config,provider:'pi',piModel:found.model,piProvider:found.provider};}
          const controller=new AbortController();res.once('close',()=>{if(!res.writableEnded)controller.abort();});
          return send(res,await analyzeScript(input.text,config,{cwd:join(store.root,'pi-run'),signal:controller.signal}));
        }
        if(action==='script-import')return send(res,await importScript(store,projectId,input));
        if(action==='live2d-save'&&method==='POST'){
          assert(Number.isInteger(input.revision),'需要项目修订号');
          let asset=null;
          if(!input.id){assert(typeof input.filename==='string'&&/^[a-f0-9]{64}\.psd$/.test(input.filename),'模型资源无效');asset=await persistPsd(store,await readFile(join(store.root,'assets',input.filename)));}
          const {project,result}=await plugins.use(projectId,'live2d.author',()=>store.transaction(projectId,input.revision,p=>saveLive2DModel(p,{id:input.id,name:input.name,characterId:input.characterId,rig:input.rig,staticFilename:input.staticFilename},asset)));
          return send(res,{project:viewProject(project),modelId:result.id});
        }
        if(action==='live2d-generate'&&method==='POST'){const job=await queue.enqueueSeeThrough(projectId,input);return send(res,{id:job.id,status:job.status},202);}
        if(action==='manage'&&method==='POST')return send(res,await manageProject(store,projectId,input));
        if(action==='duplicate'&&method==='POST')return send(res,await duplicateProject(store,projectId,input),201);
        if(action==='assets-copy'&&method==='POST')return send(res,await copyProjectAssets(store,projectId,input));
        if(action==='episode-save'&&method==='POST')return send(res,await saveEpisode(store,projectId,input));
        if(action==='episode-freeze'&&method==='POST')return send(res,await freezeEpisode(store,projectId,input,()=>({pending:immersive.pendingDependencies(projectId)})));
        if(action==='episode-check'&&method==='POST'){
          const p=await store.get('projects',projectId);assert(input.revision===p.revision,'项目已更新，请重新检查',409);const e=p.episodes?.find(e=>e.id===input.episodeId);assert(e,'章节不存在',404);
          return send(res,(await checkEpisode(store,p,e,{pending:immersive.pendingDependencies(projectId)})).report);
        }
        if(action==='preview'&&method==='POST'){
          const p=await store.get('projects',projectId);
          assert(input.revision===p.revision,'项目已有更新，请刷新工程后重新预览',409);
          if(input.gameUI!==undefined)p.gameUI=await validateGameUI(store,input.gameUI,(await assetLibrary(store)).items,p.id);
          const frozen=input.episodeId?frozenEpisode(p,input.episodeId,input.versionId):null;
          const html=await exportHtml(store,frozen?.project||p,frozen?frozen.project.sessions[0].id:input.sessionId,{preview:true,episode:frozen?.episode,frozenFonts:frozen?.fonts,verifyAssets:!!frozen}),id=randomBytes(16).toString('hex');
          for(const [key,value] of previews)if(value.expires<Date.now())previews.delete(key);
          // Keep at most two recent self-contained snapshots, bounded to 320 MB.
          let bytes=Buffer.byteLength(html);for(const value of previews.values())bytes+=value.bytes;
          while(previews.size&&(previews.size>=2||bytes>320*1024*1024)){const first=previews.keys().next().value;bytes-=previews.get(first).bytes;previews.delete(first);}
          previews.set(id,{html,bytes:Buffer.byteLength(html),expires:Date.now()+2*60*60*1000});
          return send(res,{url:'/preview/'+id,revision:p.revision});
        }
        if(action==='asset-chapters'&&method==='POST'){
          assert(Number.isInteger(input.revision),'需要项目修订号');const {project}=await store.transaction(projectId,input.revision,p=>saveAssetChapter(p,input));return send(res,viewProject(project));
        }
        if(action==='image-edit'&&method==='POST')return send(res,await saveEditedImage(store,projectId,input));
        if(action==='adopt-image-candidate'&&method==='POST')return send(res,await adoptImageCandidate(store,projectId,input));
        if(action==='media-trim'&&method==='POST'){
          const controller=new AbortController();res.once('close',()=>{if(!res.writableEnded)controller.abort();});
          return send(res,await saveTrimmedMedia(store,projectId,input,{signal:controller.signal}));
        }
        if(action==='asset-metadata'&&method==='POST'){
          return send(res,await updateAssetMetadata(store,projectId,input,(await assetLibrary(store)).items));
        }
        if(action==='character-rmbg'&&method==='POST'){const job=await queue.enqueueBackgroundRemoval(projectId,input);return send(res,{id:job.id,status:job.status},202);}
        if(action==='image-layout-compile'&&method==='POST'){const p=await store.get('projects',projectId);return send(res,await plugins.use(projectId,'prompt.enhance',plugin=>compileImageLayout(settings,{...input,style:p.style},{enhanceMediaPrompt:plugin.api.enhanceMediaPrompt})));}
        if(action==='image-layout-detect'&&method==='POST'){await store.get('projects',projectId);return send(res,await detectImageLayout(settings,input));}
        if (action === 'cover-media' && method === 'POST') {
          const job = await queue.enqueue(projectId, null, null, 'background', input.workflowId || defaultWorkflow(settings,'cover'), { prompt: input.prompt, negative: input.negative, reference: input.reference, references:input.references, width:input.width,height:input.height,layout:input.layout,enhancePrompt:input.enhancePrompt,target: 'title-cover' });
          return send(res, { id: job.id, status: job.status }, 202);
        }
        if(action==='ui-media'&&method==='POST'){
          const workflowId=input.workflowId||defaultWorkflow(settings,'ui'),workflow=String(workflowId).startsWith('api-')?mediaWorkflows(settings.media,plugins.mediaAdapters()).find(w=>w.id===workflowId):await store.get('workflows',workflowId),project=await store.get('projects',projectId),requests=prepareUIGeneration(project,input,workflow),jobs=[],errors=[];
          for(const request of requests){try{const job=await queue.enqueue(projectId,null,null,'ui',input.workflowId||defaultWorkflow(settings,'ui'),{uiSlot:request.component||'atlas',uiGeneration:request,reference:input.reference,references:input.references,prompt:request.prompt,useWorkflowSize:input.useWorkflowSize,width:input.useWorkflowSize?undefined:request.width,height:input.useWorkflowSize?undefined:request.height});jobs.push({id:job.id,status:job.status,screen:request.screen});}catch(error){errors.push({screen:request.screen,message:redact(error.message)});}}
          return send(res,{jobs,errors,...(!jobs.length?{error:errors.map(e=>e.message).join('；')}:{})},jobs.length?202:400);
        }
        if(action==='title-art-media'&&method==='POST'){
          const job=await queue.enqueue(projectId,null,null,'ui',input.workflowId||defaultWorkflow(settings,'titleArt'),{uiSlot:'titleArt',titleText:input.titleText,prompt:input.prompt||'清晰精致的视觉小说标题，细腻笔触，少量装饰',reference:input.reference,references:input.references,width:input.width,height:input.height});
          return send(res,{id:job.id,status:job.status},202);
        }
        if(action==='character-crop'&&method==='POST'){const job=await queue.enqueuePortraitCrop(projectId,input);return send(res,{id:job.id,status:job.status},202);}
        if(action==='character-media-profile'&&method==='POST')return send(res,await configureCharacterMedia(store,projectId,input,(await assetLibrary(store)).items));
        if (action === 'character-media' && method === 'POST') {
          const job = await queue.enqueue(projectId, null, null, 'portrait', input.workflowId || (settings.media.assignments.portrait?'api-'+settings.media.assignments.portrait:'builtin-krea2-t2i'), { ...input, characterId: text(input.characterId, '角色 ID', 60) });
          return send(res, { id: job.id, status: job.status }, 202);
        }
        if (!action && method === 'PUT') return send(res,await updateProject(store,projectId,input));
        assert(method === 'POST', '不支持该方法', 405);
        if (action === 'advance') {
          let p = await advance(store, user.role==='admin'?settings:{...settings,agent:{enabled:false}}, projectId, input); const warnings = [];
          if (settings.comfy.autoGenerate) { const frame = p.sessions.find(s => s.id === input.sessionId).frames.at(-1); for (const kind of MEDIA_KINDS) if (kind !== 'voice' && frame.scene.media[kind] && (settings.media.assignments[kind] || settings.comfy.assignments[kind])) { try { await queue.enqueue(projectId, input.sessionId, frame.id, kind, settings.media.assignments[kind]?'api-'+settings.media.assignments[kind]:settings.comfy.assignments[kind]); } catch (error) { warnings.push(kind + ': ' + error.message); } } p = viewProject(await store.get('projects', projectId)); }
          return send(res, { ...p, warnings });
        }
        if(action==='live2d-manage')return send(res,await archiveLive2DModel(store,projectId,input));
        if(action==='mechanics')return send(res,await configureMechanics(store,projectId,input));
        if(action==='asset-edit-nodes' && method==='POST')return send(res,await changeAssetEditNode(store,projectId,input));
        if(action==='scene-sequence')return send(res,await writeSceneSequence(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='story-graph')return send(res,await updateStoryGraph(store,projectId,input));
        if(action==='story-batch')return send(res,await batchStory(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='shot-boundary')return send(res,await restructureShots(store,projectId,input));
        if(action==='story-manage')return send(res,await manageStory(store,projectId,input));
        if(action==='asset-remove')return send(res,await removeProjectAsset(store,projectId,input,(await assetLibrary(store)).items));
        if (action === 'fork') return send(res, await forkSession(store, projectId, input));
        if (action === 'edit') return send(res, await editTurn(store, projectId, input));
        if (action === 'manual') return send(res, await addManualTurn(store, projectId, input));
        if(action==='dialogue-style')return send(res,await configureDialogueStyle(store,projectId,input));
        if(action==='ui-templates')return send(res,await configureUITemplates(store,projectId,input));
        if(action==='ui')return send(res,await configureGameUI(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='ui-crop'){
          assert(Number.isInteger(input.revision),'裁切 UI 素材需要项目修订号');
          assert(Object.hasOwn(UI_SLOTS,input.uiSlot),'UI 素材位置无效');
          const source=text(input.sourceFilename,'原始 UI 文件名',240);assert(/^[a-f0-9]{32,80}\.png$/i.test(source),'只能裁切本地 PNG UI 素材');
          assert(await store.hasAsset(source),'原始 UI 素材不存在');
          assert(input.rect && typeof input.rect==='object' && !Array.isArray(input.rect),'裁切范围无效');
          const sourceBytes=await readFile(join(store.root,'assets',source)),image=decodeRgbaPng(sourceBytes),crop=cropRgba(image,input.rect),bytes=encodeRgbaPng(crop),digest=hash(bytes),filename=digest+'.png';
          await writeFile(join(store.root,'assets',filename),bytes);
          const asset={filename,hash:digest,mime:'image/png',bytes:bytes.length,url:'/assets/'+filename,source:'ui-crop',alpha:inspectPngAlpha(bytes)};
          const {project}=await store.transaction(projectId,input.revision,p=>attachUIAsset(p,input.uiSlot,asset,{title:text(input.title||input.uiSlot,'素材名称',200),review:'needs-review',crop:{source,rect:input.rect}}));
          return send(res,viewProject(project));
        }
        if(action==='ui-upload'){
          assert(Object.hasOwn(UI_SLOTS,input.uiSlot),'UI 素材位置无效');
          const ext=extname(text(input.filename,'文件名',200)).toLowerCase();assert(['.png','.jpg','.jpeg','.webp'].includes(ext),'UI 素材仅支持 PNG/JPEG/WebP');
          assert(typeof input.base64==='string'&&input.base64.length<=24*1024*1024,'素材过大');const bytes=Buffer.from(input.base64,'base64');assert(bytes.length,'素材为空');
          const digest=hash(bytes),filename=digest+ext,asset={filename,hash:digest,mime:MIME[ext],bytes:bytes.length,url:'/assets/'+filename,source:'upload'};
          if(ext==='.png'){try{asset.alpha=inspectPngAlpha(bytes);}catch{asset.warnings=['无法验证 RGBA 透明通道，请目视检查'];}}
          await writeFile(join(store.root,'assets',filename),bytes);
          const {project}=await store.transaction(projectId,input.revision,p=>attachUIAsset(p,input.uiSlot,asset,{title:text(input.title||input.filename,'素材名称',200)}));return send(res,viewProject(project));
        }
        if(action==='voice-translate'&&method==='POST'){await store.get('projects',projectId);return send(res,await translateVoice(settings,input,{cwd:join(store.root,'pi-run')}));}
        if(action==='dialogue-texts'&&method==='POST')return send(res,await saveDialogueTexts(store,projectId,input));
        if(action==='voice-volume'&&method==='POST')return send(res,await saveVoiceVolume(store,projectId,input));
        if(action==='audio-volume'&&method==='POST')return send(res,await configureAudioVolume(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='scene-effects'&&method==='POST')return send(res,await saveSceneEffects(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='audio-regions'&&method==='POST')return send(res,await saveAudioRegion(store,projectId,input,(await assetLibrary(store)).items));
        if(action==='line-audio'&&method==='POST')return send(res,await bindLineAudio(store,projectId,input,(await assetLibrary(store)).items));
        if (action === 'voice') return send(res,await bindDialogueVoice(store,projectId,input,(await assetLibrary(store)).items));
        if (action === 'compose') return send(res, await composeStage(store, projectId, input, (await assetLibrary(store)).items));
        if (action === 'worldbook/generate') {
          const p = await store.get('projects', projectId);
          assert(input.useExisting === undefined || typeof input.useExisting === 'boolean', '参考设定开关无效');
          const generated = await worldbookGenerator(settings, input.useExisting === true ? p : null, input.prompt, { cwd: join(store.root, 'pi-run') });
          return send(res, { ...generated, sourceRevision: p.revision, projectId });
        }
        if (action === 'worldbook/activate') {
          const p = await store.get('projects', projectId);
          const book = input.worldbook ? validateWorldBook(input.worldbook) : p.worldbook;
          return send(res, retrieveWorldBook(book, [text(input.text, '触发测试文本', 5000, true)], 0));
        }
        if (action === 'worldbook/apply') {
          assert(Number.isInteger(input.revision), '应用世界书需要项目修订号');
          const book = validateWorldBook(input.worldbook);
          const { project } = await store.transaction(projectId, input.revision, current => {
            const previous = { revision: current.revision, worldbook: current.worldbook ?? null, premise: current.premise, style: current.style, characters: structuredClone(current.characters), replacedAt: new Date().toISOString() };
            const existing = new Map(current.characters.map(c => [c.id, c]));
            for (const c of book.characters) if (existing.has(c.id)) assert(existing.get(c.id).name === c.name, '角色 ID 与已有角色冲突: ' + c.id);
            if (input.applyCharacters !== false) {
              const additions = book.characters.filter(c => !existing.has(c.id)).map(c => ({ id: c.id, name: c.name, description: c.description, appearance: c.appearance, color: '#79a98a' }));
              if (additions.length) current.characters = validateCharacters([...current.characters, ...additions]);
            }
            assert(book.characters.every(c => current.characters.some(x => x.id === c.id)), '世界书包含新角色，请勾选追加角色卡或先手动建立角色卡');
            (current.worldbookHistory ||= []).push(previous);
            current.premise = book.premise; current.style = book.style; current.worldbook = book;
            delete current.outline;
            current.worldbookMeta = { skill: WORLD_BOOK_SKILL.id, version: WORLD_BOOK_SKILL.version, hash: hash(book), appliedAt: new Date().toISOString() };
            for (const s of current.sessions) appendEvent(s, 'worldbook.applied', { initialState: worldInitialState(book), hash: hash(book) });
          });
          return send(res, viewProject(project));
        }
        if (action === 'polish') {
          const p = await store.get('projects', projectId); const source = text(input.text, '待润色文本', 20000);
          const result = await generate(settings, '你是中文视觉小说编辑。保留事实、人物身份、台词前缀与剧情走向，按要求润色。直接返回编辑后的文本，不要工具、解释或 Markdown。', JSON.stringify({ characters: p.characters, style: p.style, instruction: text(input.instruction || '使台词自然、叙述有画面感', '润色要求', 3000), source }), { feature:'textEditing', cwd: join(store.root, 'pi-run') }); return send(res, result);
        }
        if (action === 'media') { const j = await queue.enqueue(projectId, input.sessionId, input.turnId, input.kind, input.workflowId || (settings.media.assignments[input.kind]?'api-'+settings.media.assignments[input.kind]:settings.comfy.assignments[input.kind]), {...input,workflowExplicit:!!input.workflowId}); return send(res, { id: j.id, status: j.status }, 202); }
        if (action === 'upload'||action==='library-upload') {
          if(input.kind==='video')assert(action==='library-upload','视频请导入素材库');
          if(action==='library-upload')assert(Number.isInteger(input.revision),'需要项目修订号');
          const ext = extname(text(input.filename, '文件名', 200)).toLowerCase(); assert(MIME[ext] && !['.svg','.psd'].includes(ext), '不支持的素材格式'); assert(MEDIA_KINDS.includes(input.kind), '素材类型错误');
          assert(MIME[ext].startsWith(input.kind==='video'?'video/':['bgm', 'sfx', 'voice'].includes(input.kind) ? 'audio/' : 'image/'), '素材格式与类别不匹配');
          assert(typeof input.base64 === 'string' && input.base64.length <= 24 * 1024 * 1024, '素材过大'); const bytes = Buffer.from(input.base64, 'base64'); assert(bytes.length, '素材为空');
          const digest = hash(bytes), filename = digest + ext, asset = { filename, hash: digest, mime: MIME[ext], bytes: bytes.length, url: '/assets/' + filename, source: 'upload' };
          if (ext === '.png') { try { asset.alpha = inspectPngAlpha(bytes); } catch {} }
          await writeFile(join(store.root, 'assets', filename), bytes);
          const { project } = await store.transaction(projectId, input.revision, p => {
            registerLibraryAsset(p,input.kind,asset,{...input,name:input.assetName||input.filename.replace(/\.[^.]+$/,'').slice(0,120)});
            if(action==='library-upload'&&input.kind==='portrait'&&input.characterId){
              attachCharacterPortrait(p,text(input.characterId,'角色 ID',60),asset,input.variant?.id?{id:text(input.variant.id,'差分 ID',60),label:text(input.variant.label||input.variant.id,'差分名称',80)}:null);
            }
            if(action==='upload'){const s = getSession(p, input.sessionId); assert(projectState(s).frames.some(f => f.id === input.turnId), '镜头不存在'); if(input.kind==='voice')attachDialogueVoice(p,input.sessionId,input.turnId,input.lineIndex,asset,input);else appendEvent(s, 'asset.attached', { turnId: input.turnId, kind: input.kind, asset });}
          }); return send(res, viewProject(project));
        }
      }
      if (method === 'GET' && path.startsWith('/assets/')) { const name = path.slice(8); assert(/^[a-f0-9]{64}\.(png|jpe?g|webp|gif|wav|mp3|ogg|flac|m4a|mp4|webm|psd)$/.test(name), '素材路径无效', 404);return await streamAsset(req,res,join(store.root,'assets',name),MIME[extname(name)]); }
      if(method==='GET'&&path.startsWith('/vendor/anime25/')){
        const relative=path.slice('/vendor/anime25/'.length);assert(relative&&!relative.split('/').some(s=>s==='..'||s==='.'||!s||!/^[a-zA-Z0-9_.-]+$/.test(s)),'资源路径无效',404);
        const file=join(appRoot,'web','vendor','anime25',relative),ext=extname(file);
        const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.md':'text/plain','.wasm':'application/wasm','.data':'application/octet-stream','.binarypb':'application/octet-stream','.tflite':'application/octet-stream'};
        assert(types[ext]||relative==='LICENSE','资源类型无效',404);
        res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'");
        const camera = relative.startsWith('lib/vendor/face_mesh/');
        if (relative === 'index.html' && url.searchParams.get('player') !== '1') assert(plugins.has('live2d.author'),'请先安装 Live2D 动态立绘制作插件',409);
        const bytes = camera ? plugins.asset('live2d-studio',relative.slice('lib/vendor/'.length)) : await readFile(file);
        assert(bytes,'未安装摄像头资源',404);
        res.writeHead(200,{'Content-Type':types[ext]||'text/plain','Cache-Control':'no-store'});return res.end(bytes);
      }
      const pluginAsset=path.match(/^\/plugin-assets\/([a-z0-9-]+)\/([a-zA-Z0-9_-]+\.mjs)$/);
      if (method==='GET' && pluginAsset) {
        const bytes=plugins.asset(pluginAsset[1],pluginAsset[2]);assert(bytes,'插件资源未安装',404);
        res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(bytes);
      }
      const staticFiles = {'/dedicated-workspace.css':['dedicated-workspace.css','text/css'],'/voice-catalog.mjs':['voice-catalog.mjs','text/javascript'],'/project-content.mjs':['project-content.mjs','text/javascript'],'/workflow-import.mjs':['workflow-import.mjs','text/javascript'],...(typeof GALHUB_PERSONAL === 'undefined' ? {'/access':['access.html','text/html'],'/access.mjs':['access.mjs','text/javascript'],'/viewer':['viewer.html','text/html'],'/viewer.mjs':['viewer.mjs','text/javascript']} : {}),  '/scene-effects.mjs':['scene-effects.mjs','text/javascript'], '/effects-editor.mjs':['effects-editor.mjs','text/javascript'], '/effects.css':['effects.css','text/css'], '/uuid.mjs':['uuid.mjs','text/javascript'], '/ui-config.mjs':['ui-config.mjs','text/javascript'], '/ui-editor.mjs':['ui-editor.mjs','text/javascript'], '/game-ui-player.mjs':['game-ui-player.mjs','text/javascript'], '/ui.css':['ui.css','text/css'], '/game-ui.css':['game-ui.css','text/css'], '/typography.mjs': ['typography.mjs', 'text/javascript'], '/fonts.mjs': ['fonts.mjs', 'text/javascript'], '/': ['index.html', 'text/html'], '/app.mjs': ['app.mjs', 'text/javascript'], '/persistence.mjs': ['persistence.mjs', 'text/javascript'], '/worldbook.mjs': ['worldbook.mjs', 'text/javascript'], '/workflows.mjs': ['workflows.mjs', 'text/javascript'], '/staging.mjs': ['staging.mjs', 'text/javascript'], '/assets.mjs': ['assets.mjs', 'text/javascript'], '/assets.css': ['assets.css', 'text/css'], '/style.css': ['style.css', 'text/css'], '/theme.css': ['theme.css', 'text/css'], '/scene.svg': ['scene.svg', 'image/svg+xml'] };
      staticFiles['/studio-community.mjs']=['studio-community.mjs','text/javascript'];
      staticFiles['/community-publish.mjs']=['community-publish.mjs','text/javascript'];
      for(const file of ['dialogue-data.mjs','dialogue-tools.mjs','voice-translation.mjs','text-workspace.mjs','audio-layers.mjs'])staticFiles['/'+file]=[file,'text/javascript'];
      staticFiles['/text-workspace.css']=['text-workspace.css','text/css'];
      staticFiles['/dialogue-tools.css']=['dialogue-tools.css','text/css'];
      staticFiles['/voice.mjs']=['voice.mjs','text/javascript'];staticFiles['/voice-player.mjs']=['voice-player.mjs','text/javascript'];
      for(const name of ['asset-catalog.mjs','ui-design-presets.mjs','ui-prompts.mjs','dialogue-style.mjs','story-tree.mjs','story-graph.mjs','story-routing.mjs','graph-branch.mjs'])staticFiles['/'+name]=[name,'text/javascript'];
      staticFiles['/story-graph.css']=['story-graph.css','text/css'];
      staticFiles['/game-ui-actions.mjs'] = ['game-ui-actions.mjs', 'text/javascript'];
      staticFiles['/text-reveal.mjs'] = ['text-reveal.mjs', 'text/javascript'];
      staticFiles['/image-layout.mjs']=['image-layout.mjs','text/javascript'];
      staticFiles['/simple-model-audit.mjs']=['simple-model-audit.mjs','text/javascript'];
      staticFiles['/image-layout-editor.mjs']=['image-layout-editor.mjs','text/javascript'];
      staticFiles['/image-layout.css']=['image-layout.css','text/css'];
      staticFiles['/panel-folds.mjs']=['panel-folds.mjs','text/javascript'];
      staticFiles['/workspace-splitter.mjs'] = ['workspace-splitter.mjs', 'text/javascript'];
      staticFiles['/mechanics-runtime.mjs']=['mechanics-runtime.mjs','text/javascript'];
      staticFiles['/gameplay-tables.mjs']=['gameplay-tables.mjs','text/javascript'];
      staticFiles['/gameplay-editor.mjs']=['gameplay-editor.mjs','text/javascript'];
      staticFiles['/mechanics-editor.mjs']=['mechanics-editor.mjs','text/javascript'];
      staticFiles['/chapters.mjs']=['chapters.mjs','text/javascript'];
      staticFiles['/playback-controls.mjs'] = ['playback-controls.mjs', 'text/javascript'];
      staticFiles['/playback-controls.css'] = ['playback-controls.css', 'text/css'];
      staticFiles['/workflow-selection.mjs']=['workflow-selection.mjs','text/javascript'];staticFiles['/ui-workflow-prompts.mjs']=['ui-workflow-prompts.mjs','text/javascript'];
      staticFiles['/gallery.mjs']=['gallery.mjs','text/javascript'];staticFiles['/gallery-editor.mjs']=['gallery-editor.mjs','text/javascript'];
      for(const name of ['ui-menu-components.mjs','ui-skin-editor.mjs','ui-canvas-selection.mjs','panel-state.mjs','ui-components.css'])staticFiles['/'+name]=[name,name.endsWith('.css')?'text/css':'text/javascript'];
      staticFiles['/publish-preview.mjs'] = ['publish-preview.mjs', 'text/javascript'];
      staticFiles['/game-export.mjs']=['game-export.mjs','text/javascript'];
      staticFiles['/episodes.mjs']=['episodes.mjs','text/javascript'];
      staticFiles['/game-export.css']=['game-export.css','text/css'];
      staticFiles['/projects.mjs'] = ['projects.mjs', 'text/javascript'];
      staticFiles['/projects.css'] = ['projects.css', 'text/css'];
      if (method === 'GET' && ['/live2d.mjs','/live2d.css'].includes(path)) {
        const bytes = plugins.asset('live2d-studio',path.slice(1));
        assert(bytes,'请先安装 Live2D 动态立绘制作插件',404);
        res.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css':'text/javascript'});
        return res.end(bytes);
      }
      staticFiles['/plugin-manager.mjs']=['plugin-manager.mjs','text/javascript'];
      staticFiles['/plugin-presentation.mjs']=['plugin-presentation.mjs','text/javascript'];
      staticFiles['/model-preparation.mjs']=['model-preparation.mjs','text/javascript'];
      staticFiles['/character-media-ui.mjs']=['character-media-ui.mjs','text/javascript'];
      staticFiles['/image-crop.mjs'] = ['image-crop.mjs', 'text/javascript'];
      for(const name of ['asset-refinery.mjs','workbench-catalog.mjs','asset-workbench.css'])staticFiles['/'+name]=[name,name.endsWith('.css')?'text/css':'text/javascript'];
      staticFiles['/studio.css'] = ['studio.css', 'text/css'];
      for(const name of ['asset-dependency-panel.mjs','asset-dependencies.mjs'])staticFiles['/'+name]=[name,'text/javascript'];
      staticFiles['/asset-edit-canvas.mjs']=['asset-edit-canvas.mjs','text/javascript'];
      staticFiles['/candidate-adoption.mjs']=['candidate-adoption.mjs','text/javascript'];
      staticFiles['/asset-edit-canvas.css']=['asset-edit-canvas.css','text/css'];
      if(method==='GET' && ['/studio-agent.mjs','/studio-agent.css'].includes(path)) {
        const bytes=plugins.asset('studio-assistant',path.slice(1));assert(bytes,'请先安装制作助手插件',404);
        res.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css':'text/javascript'});return res.end(bytes);
      }
      for (const name of ['system-prompts.mjs','episode-selection.mjs','script-io.mjs','media-settings.mjs', 'theme-studio.mjs', 'command-palette.mjs']) staticFiles['/' + name] = [name, 'text/javascript'];
      for(const name of ['webgal-editor.mjs','webgal-schema.mjs','webgal-source.mjs','webgal-animation.mjs','webgal-animation-editor.mjs'])staticFiles['/'+name]=[name,'text/javascript'];
      staticFiles['/webgal.css']=['webgal.css','text/css'];
      for(const name of ['immersive.mjs','immersive-input.mjs','immersive.css','model-routing.mjs'])staticFiles['/'+name]=[name,name.endsWith('.css')?'text/css':'text/javascript'];
      if (method === 'GET' && staticFiles[path]) { const [file, mime] = staticFiles[path]; res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(await readFile(join(appRoot, 'web', file))); }
      throw new AppError('资源不存在', 404);
    } catch (error) { if (!res.headersSent) send(res, { ...(error.pluginConflict?{pluginConflict:error.pluginConflict}:{}), error: error.code === 'ENOENT' ? '资源不存在' : redact(error.message), status: error.status || 500 }, error.code === 'ENOENT' ? 404 : error.status || 500); else res.destroy(); }
  });
  server.requestTimeout = 660000; server.on('close', () => {queue.stop();studioAgent.stop();webgalApi.stop();immersive.stop();void gameExports.stop();void modelAudit.stop();void imageModel.stop();});
  return { server, store, queue, studioAgent, immersive, gameExports, getSettings: () => settings };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { dataDir, authDir, port } = await workspaceOptions(appRoot);
  const { server, store } = await createApp({ dataDir, authDir,exportDir:process.env.GAL_STUDIO_EXPORT_DIR||join(appRoot,'outputs','games') });
  server.listen(port, '127.0.0.1', () => console.log('Agentic-Galhub: http://127.0.0.1:' + port + '\nData: ' + store.root));
  server.on('error', error => { console.error(redact(error.message)); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { server.close(); });
}
