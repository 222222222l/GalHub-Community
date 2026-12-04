import test from 'node:test';
import assert from 'node:assert/strict';
import {episodeSelectionRanges} from '../web/episode-selection.mjs';

test('graph chapters resolve shared aliases, groups and reject gaps or mixed branches', () => {
  const project={sessions:[{id:'a',name:'A',frames:['1','2','3'].map(id=>({id}))},{id:'b',name:'B',frames:['1','2','4'].map(id=>({id}))}]};
  const target=(sessionId,turnId)=>({sessionId,turnId});
  const shared=[target('a','1'),target('b','1')];
  assert.equal(episodeSelectionRanges(project,[shared]).length,2);
  assert.deepEqual(episodeSelectionRanges(project,[shared,[target('b','2'),target('b','4')]]),[
    {sessionId:'b',name:'B',startTurnId:'1',endTurnId:'4',count:3,first:1,last:3}
  ]);
  assert.deepEqual(episodeSelectionRanges(project,[shared,[target('a','3')]]),[]);
  assert.deepEqual(episodeSelectionRanges(project,[[target('a','3')],[target('b','4')]]),[]);
  assert.deepEqual(episodeSelectionRanges(project,[]),[]);
});
