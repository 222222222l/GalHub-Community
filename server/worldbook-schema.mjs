import {readFile} from 'node:fs/promises';
import {assert} from './util.mjs';

export const WORLD_BOOK_TEMPLATE=JSON.parse(await readFile(new URL('../prompt/worldbook-template.json',import.meta.url),'utf8'));
function schemaOf(value){
  if(Array.isArray(value))return {type:'array',items:schemaOf(value[0]??'')};
  if(value&&typeof value==='object')return {type:'object',properties:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,schemaOf(v)])),required:Object.keys(value),additionalProperties:false};
  return {type:typeof value};
}
export const WORLD_BOOK_SCHEMA=schemaOf(WORLD_BOOK_TEMPLATE);
const root=WORLD_BOOK_SCHEMA.properties;
root.outline.properties.acts.minItems=3;root.outline.properties.acts.maxItems=5;
root.outline.properties.endings.minItems=2;root.outline.properties.endings.maxItems=8;
for(const [key,min,max] of [['characters',1,20],['locations',1,24],['factions',0,16],['variables',1,30],['entries',8,48]])Object.assign(root[key],{minItems:min,maxItems:max});
root.characters.items.properties.relationships.items.properties.target.description='已声明的 characters.id，或 player';
root.variables.items.properties.type.enum=['number','boolean','string'];
root.variables.items.properties.initial={anyOf:[{type:'number'},{type:'boolean'},{type:'string'}],description:'必须与本项 type 一致'};
const entry=root.entries.items.properties;
entry.position.enum=['before_character','after_character','before_author','after_author','at_depth'];
entry.selectiveLogic.enum=['and_any','and_all','not_any','not_all'];
for(const [key,min,max] of [['depth',0,20],['order',-10000,10000],['priority',0,100],['probability',0,100]])Object.assign(entry[key],{type:'integer',minimum:min,maximum:max});

// Also enforce the template locally: an API may ignore response_format.
// Semantic constraints (references, variable types, playable choices) remain
// in validateWorldBook, including backward-compatible import defaults.
export function validateWorldBookTemplate(value,schema=WORLD_BOOK_SCHEMA,path='worldbook'){
  if(schema.anyOf){assert(schema.anyOf.some(s=>typeof value===s.type),path+' 类型不符合模板');return value;}
  const valid=schema.type==='array'?Array.isArray(value):schema.type==='object'?value&&typeof value==='object'&&!Array.isArray(value):schema.type==='integer'?Number.isInteger(value):typeof value===schema.type;
  assert(valid,path+' 类型不符合模板');
  if(schema.enum)assert(schema.enum.includes(value),path+' 取值不符合模板');
  if(schema.minimum!==undefined)assert(value>=schema.minimum&&value<=schema.maximum,path+' 超出模板范围');
  if(schema.type==='object'){
    for(const key of schema.required)assert(Object.hasOwn(value,key),path+'.'+key+' 是必填字段');
    assert(Object.keys(value).every(k=>Object.hasOwn(schema.properties,k)),path+' 包含模板以外字段');
    for(const [key,child] of Object.entries(schema.properties))validateWorldBookTemplate(value[key],child,path+'.'+key);
  }
  if(schema.type==='array'){
    assert(value.length>=(schema.minItems??0)&&value.length<=(schema.maxItems??100),path+' 数量不符合模板');
    value.forEach((v,i)=>validateWorldBookTemplate(v,schema.items,path+'['+i+']'));
  }
  return value;
}
