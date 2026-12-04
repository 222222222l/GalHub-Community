// Each graph node can represent a group of turns or aliases on shared worldlines.
export function episodeSelectionRanges(project, nodes) {
  if (!nodes.length || nodes.some(targets => !targets.length)) return [];
  return project.sessions.flatMap(session => {
    if (!nodes.every(targets => targets.some(t => t.sessionId === session.id))) return [];
    const ids = new Set(nodes.flat().filter(t => t.sessionId === session.id).map(t => t.turnId));
    const indexes = session.frames.flatMap((frame, index) => ids.has(frame.id) ? [index] : []);
    if (indexes.length !== ids.size || !indexes.length) return [];
    const first = indexes[0], last = indexes.at(-1);
    if (last - first + 1 !== indexes.length) return [];
    return [{sessionId: session.id, name: session.name, startTurnId: session.frames[first].id,
      endTurnId: session.frames[last].id, count: indexes.length, first: first + 1, last: last + 1}];
  });
}
