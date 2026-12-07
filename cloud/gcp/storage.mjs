// Private GCS state uses generation preconditions to serialize updates across Cloud Run instances.
const api = 'https://storage.googleapis.com';
const objectUrl = (bucket, key) => api+'/storage/v1/b/'+encodeURIComponent(bucket)+'/o/'+encodeURIComponent(key);
export class Fault extends Error {
  constructor(status,message) { super(message); this.status=status; }
}
export function requireValue(value,status,message) {
  if (!value) throw new Fault(status,message);
}
export function googleStorage(bucket) {
  let token, expires=0;
  async function request(url,init={},timeout=90000) {
    if (Date.now()>expires) {
      const result=await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(5000)});
      if (!result.ok) throw new Fault(503,'云端身份暂不可用');
      const data=await result.json(); token=data.access_token; expires=Date.now()+(data.expires_in-60)*1000;
    }
    return fetch(url,{...init,redirect:'error',headers:{...init.headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(timeout)});
  }
  const putUrl=(key,params)=>api+'/upload/storage/v1/b/'+encodeURIComponent(bucket)+'/o?'+new URLSearchParams({name:key,...params});
  async function metadata(key) {
    const res=await request(objectUrl(bucket,key)+'?fields=generation,size');
    if (res.status===404) return null;
    requireValue(res.ok,503,'存储暂时不可读');return res.json();
  }
  async function media(key,generation,timeout) {
    const res=await request(objectUrl(bucket,key)+'?alt=media&generation='+encodeURIComponent(generation),{},timeout);
    if(res.status===404)return null;
    requireValue(res.ok,503,'作品暂时不可读');return res;
  }
  async function bytes(key,generation){
    const response=await media(key,generation);return response?Buffer.from(await response.arrayBuffer()):null;
  }
  const registry='registry/catalog.json';
  async function read(key=registry) {
    for(let attempt=0;attempt<6;attempt++) {
      const meta=await metadata(key);
      if(!meta)return {generation:'0',games:{}};
      const content=await bytes(key,meta.generation);
      if(content)return {generation:meta.generation,games:JSON.parse(content).games};
    }
    throw new Fault(503,'目录正在更新，请重试');
  }
  return {metadata,bytes,read,async stream(key,generation){return (await media(key,generation,900000))?.body;},
    async update(change,key=registry) {
      for(let n=0;n<10;n++) {
        const {generation,games}=await read(key);
        const result=change(games);
        const res=await request(putUrl(key,{uploadType:'media',ifGenerationMatch:generation}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({games})});
        if(res.status===412)continue;
        requireValue(res.ok,503,'目录写入失败，请重试');return result;
      }
      throw new Fault(409,'目录正在更新，请重试');
    },
    async putCover(key,body) {
      const res=await request(putUrl(key,{uploadType:'media',ifGenerationMatch:'0'}),{method:'POST',headers:{'Content-Type':'image/jpeg'},body});
      if(res.status===412){const meta=await metadata(key);requireValue(meta,503,'请重新上传封面');return meta.generation;}
      requireValue(res.ok,503,'封面上传失败');return (await res.json()).generation;
    },
    async remove(key,generation) {
      const res=await request(objectUrl(bucket,key)+'?ifGenerationMatch='+encodeURIComponent(generation),{method:'DELETE'});
      requireValue(res.ok||res.status===404||res.status===412,503,'云端无法清理损坏的上传');
    },
    async session(key,size,origin,contentType='text/html') {
      const res=await request(putUrl(key,{uploadType:'resumable',ifGenerationMatch:'0'}),{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':contentType,'X-Upload-Content-Length':String(size),...(origin?{Origin:origin}:{})},body:JSON.stringify({cacheControl:'private, no-store',contentType})});
      requireValue(res.ok&&res.headers.get('location'),503,'创建上传会话失败');
      return res.headers.get('location');
    }
  };
}
