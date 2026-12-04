import {readFile} from 'node:fs/promises';
export const readScriptSkill=()=>readFile(new URL('../skills/gal-script-json/SKILL.md',import.meta.url),'utf8');
export async function scriptSkillBundle(){return {name:'gal-script-json',skill:await readScriptSkill(),example:JSON.parse(await readFile(new URL('../resources/scripts/example.json',import.meta.url),'utf8'))};}
