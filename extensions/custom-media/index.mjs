export function activate({apiUrl,renderTemplate,assert}) {
  return {media:{'custom-http':{
    preset:{name:'自定义 HTTP JSON / 二进制接口',baseUrl:'',model:''},
    references:true,lyrics:true,templateInputs:true,
    validate(p) {
      assert(p.requestPath,'自定义接口需要请求路径');
      if(p.outputEncoding!=='binary') assert(p.responsePath,'请设置结果字段路径');
      if(p.pollPath) assert(p.taskIdPath && p.statusPath,'异步接口需要任务 ID 和状态字段');
    },
    build(p,v,{vars,prompt}) {
      return {url:apiUrl(p,p.requestPath),body:p.requestTemplate?renderTemplate(p.requestTemplate,vars):{model:p.model,prompt,...p.params}};
    }
  }}};
}
