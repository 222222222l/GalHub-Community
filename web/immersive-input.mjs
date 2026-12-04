// /meta separates in-world input from author directions in the same message.
// Escape it as \\/meta to mention the command literally in dialogue.
export function immersiveInput(value) {
  const raw = String(value || '').trim();
  const marker = /(?<!\\)\/meta(?=\s|$)/i.exec(raw);
  const literal = value => value.replace(/\\\/meta(?=\s|$)/gi, '/meta');
  if (!marker) return {mode:'play',text:literal(raw),metaText:''};
  const playText=literal(raw.slice(0,marker.index).replace(/\+\s*$/, '').trim());
  const metaText=raw.slice(marker.index+5).trim();
  return {mode:playText?'mixed':'meta',text:playText||metaText,metaText};
}
// The option button only submits its saved label. Drafts require an explicit send.
export function immersiveChoiceInput(label) {
  return String(label).replace(/(?<!\\)\/meta(?=\s|$)/gi,'\\/meta');
}
export function immersivePosition(project, request, current) {
  if (request.status !== 'committed' || !request.turnId) return current;
  const session = project.sessions.find(s => s.id === request.resultSessionId);
  const index = session?.frames.findIndex(f => f.id === request.turnId) ?? -1;
  if(index<0)return current;
  const line=request.historyEdited&&current.sessionId===session.id&&current.index===index?current.line:0;
  return {sessionId:session.id,index,line};
}
