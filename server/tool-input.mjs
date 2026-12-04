import {assert} from './util.mjs';

export function validateToolInput(schema,value,path='参数'){
  if(Array.isArray(schema.type)){const kind=value===null?'null':Array.isArray(value)?'array':typeof value;assert(schema.type.includes(kind),path+' 类型无效');if(kind!=='null')validateToolInput({...schema,type:kind},value,path);return;}
  if(schema.type==='object'){
    assert(value&&typeof value==='object'&&!Array.isArray(value),path+' 必须是对象');
    for(const k of Object.keys(value))assert(!['__proto__','constructor','prototype'].includes(k),path+' 包含保留字段');
    for(const k of schema.required||[])assert(value[k]!==undefined,path+'.'+k+' 为必填项');
    for(const [k,v] of Object.entries(value)){if(schema.properties?.[k])validateToolInput(schema.properties[k],v,path+'.'+k);else if(schema.additionalProperties===false)assert(false,path+'.'+k+' 不是支持的参数');else if(v&&typeof v==='object')validateToolInput(Array.isArray(v)?{type:'array',items:{}}:{type:'object'},v,path+'.'+k);}
  }else if(schema.type==='array'){assert(Array.isArray(value),path+' 必须是数组');assert(!schema.maxItems||value.length<=schema.maxItems,path+' 项数过多');value.forEach((v,i)=>validateToolInput(schema.items,v,path+'.'+i));}
  else if(schema.type==='string'){assert(typeof value==='string',path+' 必须是文本');assert(!schema.maxLength||value.length<=schema.maxLength,path+' 太长');}
  else if(schema.type==='number'||schema.type==='integer')assert(typeof value==='number'&&Number.isFinite(value)&&(schema.type!=='integer'||Number.isInteger(value)),path+' 必须是有效数字');
  else if(schema.type==='boolean')assert(typeof value==='boolean',path+' 必须是布尔值');
  if(schema.enum)assert(schema.enum.includes(value),path+' 必须为 '+schema.enum.join(' / '));
  if(schema.minimum!==undefined)assert(value>=schema.minimum,path+' 小于下限');if(schema.maximum!==undefined)assert(value<=schema.maximum,path+' 超过上限');
}
