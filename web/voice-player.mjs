// Self-contained so exported games use the same interruption/playback behavior.
export function createDialogueAudio(audio) {
  let key = '', pending = false, generation = 0;
  function stop() { generation++; pending = false; key = ''; audio.pause(); audio.removeAttribute('src'); }
  function sync({ id, src, enabled = true, volume = 1, keepOnAdvance = false }) {
    if(enabled&&!src&&keepOnAdvance){audio.volume=volume;return;}
    if (!enabled || !src) { stop(); return; }
    audio.volume = volume;
    if (key === id) return;
    stop(); key = id; const token = generation;
    audio.src = src; pending = true;
    Promise.resolve(audio.play()).catch(() => {}).finally(() => { if (token === generation) pending = false; });
  }
  return { sync, stop, busy: () => !!key && (pending || (!audio.paused && !audio.ended)) };
}
