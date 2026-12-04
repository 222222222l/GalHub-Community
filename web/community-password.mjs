export const passwordHint='8–128 个字符，大写字母、小写字母、数字、特殊符号中至少包含两类。';
const types=[/\p{Lu}/u,/\p{Ll}/u,/\p{Nd}/u,/[\p{P}\p{S}]/u];

export function passwordError(value){
  const length=typeof value==='string'?[...value].length:0;
  if(length<8||length>128)return '密码须为 8–128 个字符。';
  if(types.filter(type=>type.test(value)).length<2)return '大写字母、小写字母、数字、特殊符号中至少需要两类。';
  return '';
}
