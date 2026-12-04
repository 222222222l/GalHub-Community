export const LANGUAGES={zh:'中文',en:'English',ja:'日本語'};
export function detectLanguage(text=''){return /[\u3040-\u30ff]/u.test(text)?'ja':/[\u3400-\u9fff]/u.test(text)?'zh':'en';}
export function dialogueDraft(line, saved, voice){
  if(saved)return structuredClone(saved);
  const sourceLanguage=detectLanguage(line.text);
  return {lineText:line.text,speaker:line.speaker,selected:false,sourceLanguage,variants:{zh:'',en:'',ja:'',[sourceLanguage]:line.text,...(voice?.text?{ja:voice.text}:{})},captionSource:voice?.caption||'穏やかで優しい若い女性。自然な会話。',captionLanguage:detectLanguage(voice?.caption||'自然な会話'),captionJa:voice?.caption||'穏やかで優しい若い女性。自然な会話。'};
}
// Preserve recorded story order. Chapter state is a label, never a lexical sort key.
export function dialogueRows(project){return project.sessions.flatMap(session=>session.frames.flatMap((frame,index)=>frame.scene.lines.map((line,lineIndex)=>({sessionId:session.id,sessionName:session.name,turnId:frame.id,index,lineIndex,line,chapter:frame.stateAfter?.chapter??'',title:frame.scene.title,draft:dialogueDraft(line,frame.texts?.[lineIndex],frame.voices?.[lineIndex]),voice:frame.voices?.[lineIndex],cue:frame.audioCues?.[lineIndex]}))));}
export function audioDownloadName(name,filename){return (String(name||'配音').replace(/[<>:"/\\|?*\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().replace(/[. ]+$/g,'').slice(0,110)||'配音')+'.'+filename.split('.').at(-1);}
