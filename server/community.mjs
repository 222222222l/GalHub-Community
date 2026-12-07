// Community catalogue adapter. No local workspace tokens or project data leave this boundary.
export const officialCommunityOrigin='https://galhub-catalog-601687902275.us-central1.run.app';
const MAX_GAMES = 48;
const GAME_ID = /^[a-zA-Z0-9_-]{8,80}$/;

export function communityEndpoint(input) {
  if (!input) return null;
  const url = new URL(input);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))
    throw Error('社区 API 地址必须使用 HTTPS（本地回环调试除外）');
  if (url.username || url.password || url.hash || url.search)
    throw Error('社区 API 地址不能包含账号、密码或查询参数');
  return url;
}

export function publicCommunityLink(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    return (url.protocol === 'https:' || (url.protocol === 'http:' && local)) && !url.username && !url.password
      ? url.href : null;
  } catch { return null; }
}

export function normalizeCommunityGame(raw) {
  if (!raw || typeof raw !== 'object' || !GAME_ID.test(raw.id)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
  const playUrl = publicCommunityLink(raw.playUrl);
  if (!title || !playUrl) return null;
  const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const author = clean(raw.authorName || raw.author?.displayName, 80);
  return {
    id: raw.id,
    title,translations:raw.translations,
    description: clean(raw.description, 600),
    authorName: author || '匿名作者',
    genre: clean(raw.genre, 48) || 'visual-novel',
    language: clean(raw.language, 20) || 'zh-CN',
    coverUrl: raw.hasCover===true && /^[a-f0-9]{32}$/.test(raw.id) && /^[a-f0-9]{32}$/.test(raw.version)
      ? '/api/community/covers/'+raw.id+'/'+raw.version : publicCommunityLink(raw.coverUrl),
    hasCover:raw.hasCover===true,size:Number.isSafeInteger(raw.size)?raw.size:null,
    likeCount:Number.isSafeInteger(raw.likeCount)&&raw.likeCount>=0?raw.likeCount:0,
    favoriteCount:Number.isSafeInteger(raw.favoriteCount)&&raw.favoriteCount>=0?raw.favoriteCount:0,
    playUrl,
    downloadUrl:publicCommunityLink(raw.downloadUrl),shareUrl:publicCommunityLink(raw.shareUrl),
    updatedAt: typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
      ? new Date(raw.updatedAt).toISOString() : null,
    version: clean(raw.version, 36),
    tags: Array.isArray(raw.tags) ? raw.tags.filter(t => typeof t === 'string')
      .slice(0, 6).map(t => t.trim().slice(0, 24)).filter(Boolean) : []
  };
}

const catalogId=value=>typeof value==='string'&&/^[0-9a-f]{32}$/.test(value);
export function normalizeCommunityPlugin(raw){
  if(!raw||!catalogId(raw.id)||!catalogId(raw.version)||!['package','github','builtin'].includes(raw.sourceKind))return null;
  const item={};for(const key of ['id','version','pluginId','pluginVersion','title','summary','description','authorName','category','sourceKind','format','license','releaseTag','installHint','updatedAt','sha256'])item[key]=typeof raw[key]==='string'?raw[key].slice(0,4000):'';
  const repo=publicCommunityLink(raw.repoUrl);
  return {...item,translations:raw.translations,downloads:Number.isSafeInteger(raw.downloads)?raw.downloads:0,repoUrl:repo&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(repo)?repo:null,official:raw.official===true,size:Number.isSafeInteger(raw.size)?raw.size:0,engineApiVersion:raw.engineApiVersion===1?1:null,capabilities:(Array.isArray(raw.capabilities)?raw.capabilities:[]).filter(v=>typeof v==='string').slice(0,12),tags:(Array.isArray(raw.tags)?raw.tags:[]).filter(v=>typeof v==='string').slice(0,12),filename:/^[\w.+-]+\.galhub-plugin$/.test(raw.filename)?raw.filename:'plugin.galhub-plugin',downloadUrl:raw.sourceKind==='package'?`/api/community/plugins/${raw.id}/${raw.version}/download`:null};
}
export function createCommunityReader({ apiUrl = process.env.GALHUB_COMMUNITY_API_URL || '', fetcher = globalThis.fetch } = {}) {
  const base = communityEndpoint(apiUrl);
  let cachedFeed,expires=0,inFlight;
  async function publicJson(path) {
    const response=await fetcher(new URL(path,base),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('无法读取社区插件版本');
    return response.json();
  }
  return {
    configured: !!base,
    async feed() {
      if(!base)return [];
      if(cachedFeed && Date.now()<expires)return cachedFeed;
      if(!inFlight)inFlight=publicJson('/v1/plugin-feed').then(({plugins})=>{
        if(!Array.isArray(plugins))throw Error('插件更新目录无效');
        cachedFeed=plugins;expires=Date.now()+60000;return plugins;
      }).finally(()=>{inFlight=null;});
      return inFlight;
    },
    async edition(id,version) {
      if(!base||![id,version].every(catalogId))return null;
      const {editions}=await publicJson('/v1/plugins/'+id+'/versions');
      return normalizeCommunityPlugin(editions.find(e=>e.id===id&&e.version===version));
    },
    async listPlugins(params=new URLSearchParams()){
      if(!base)return {plugins:[],nextCursor:null};const url=new URL('/v1/plugins',base);
      for(const key of ['q','category','source','official','sort','limit','cursor'])if(params.has(key))url.searchParams.set(key,params.get(key).slice(0,120));
      const response=await fetcher(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('无法读取社区插件目录');
      const data=await response.json();return {plugins:data.plugins.slice(0,48).map(normalizeCommunityPlugin).filter(Boolean),nextCursor:catalogId(data.nextCursor)?data.nextCursor:null};
    },
    async downloadPlugin(id,version){
      if(!base||!catalogId(id)||!catalogId(version))return null;
      const response=await fetcher(new URL(`/api/community/plugins/${id}/${version}/download`,base),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(60000)});
      if(response.status===404)return null;if(!response.ok)throw Error('插件下载失败');
      const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>32*1024*1024)throw Error('插件超过 32 MiB');chunks.push(chunk);}
      return {bytes:Buffer.concat(chunks),filename:(response.headers.get('content-disposition')||'').match(/filename="([\w.+-]+\.galhub-plugin)"/)?.[1]||`${id}.galhub-plugin`};
    },
    async cover(id,version){
      if(!base || ![id,version].every(s=>/^[a-f0-9]{32}$/.test(s)))return null;
      const res=await fetcher(new URL('/api/community/covers/'+id+'/'+version,base),{signal:AbortSignal.timeout(12000),redirect:'error'});
      if(res.status===404)return null;
      if(!res.ok || res.headers.get('content-type')!=='image/jpeg')throw Error('暂时无法读取封面');
      const chunks=[];let size=0;
      for await(const chunk of res.body){size+=chunk.length;if(size>512*1024)throw Error('封面过大');chunks.push(chunk);}
      return Buffer.concat(chunks);
    },
    async list({ query = '', genre = '', sort = 'recent', limit = 24, cursor = '' } = {}) {
      if (!base) return { state: 'unconfigured', games: [], nextCursor: null };
      const url = new URL('/v1/games', base);
      const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(MAX_GAMES, limit)) : 24;
      url.searchParams.set('limit', String(safeLimit));
      if (/^\d{1,2}$/.test(cursor)) url.searchParams.set('cursor',cursor);
      if (query) url.searchParams.set('q', String(query).trim().slice(0, 80));
      if (genre) url.searchParams.set('genre', String(genre).trim().slice(0, 48));
      url.searchParams.set('sort',['oldest','likes','favorites'].includes(sort)?sort:'recent');
      let response;
      try {
        response = await fetcher(url.href, {
          method: 'GET', headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(8000), redirect: 'error',
          credentials: 'omit'
        });
      } catch {
        throw Error('无法连接社区服务，请检查网络后重试。已下载的独立 HTML 仍可离线游玩。');
      }
      if (!response.ok) throw Error('社区暂时不可访问（HTTP ' + response.status + '）');
      const data = await response.json();
      if (!data || !Array.isArray(data.games)) throw Error('社区 API 返回的数据格式不符合契约');
      const games = data.games.slice(0, safeLimit).map(normalizeCommunityGame).filter(Boolean);
      return { state: 'ready', games, nextCursor: /^\d{1,2}$/.test(data.nextCursor)?String(data.nextCursor):null };
    }
  };
}
