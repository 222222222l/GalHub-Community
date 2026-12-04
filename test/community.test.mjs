import test from 'node:test';
import assert from 'node:assert/strict';
import {
  communityEndpoint, publicCommunityLink, normalizeCommunityGame, createCommunityReader
} from '../server/community.mjs';

test('community API requires secure origin, without embedded credentials', () => {
  assert.equal(communityEndpoint(''), null);
  assert.equal(communityEndpoint('https://community.example.com').origin, 'https://community.example.com');
  assert.equal(communityEndpoint('http://127.0.0.1:8787').origin, 'http://127.0.0.1:8787');
  for (const value of ['http://example.com', 'https://name:pass@example.com', 'https://example.com?token=key']) {
    assert.throws(() => communityEndpoint(value));
  }
});
test('game links accept HTTPS and reject script and embedded tokens', () => {
  assert.equal(publicCommunityLink('javascript:alert(1)'), null);
  assert.equal(publicCommunityLink('https://user:token@example.com'), null);
  assert.equal(publicCommunityLink('https://example.com/play'), 'https://example.com/play');
});
test('remote games expose only validated display metadata', () => {
  const value = normalizeCommunityGame({
    id: 'game_12345678', title: '  Demo  ', description: '<b>hello</b>',
    playUrl: 'https://play.example.com/game', coverUrl: 'javascript:alert(1)',
    tags: ['visual', 'story', 99], apiKey: 'must-not-appear'
  });
  assert.equal(value.title, 'Demo');
  assert.equal(value.coverUrl, null);
  assert.equal(value.apiKey, undefined);
  assert.deepEqual(value.tags, ['visual', 'story']);
  assert.equal(normalizeCommunityGame({id: '../', title:'bad', playUrl:'https://example.com'}), null);
});
test('unconfigured reader has explicit empty state without any network call', async () => {
  const reader = createCommunityReader({apiUrl:'',fetcher:()=>{throw Error('unexpected network');}});
  assert.deepEqual(await reader.list(), {state:'unconfigured',games:[],nextCursor:null});
});
test('remote catalogue validates result and applies listing filters', async () => {
  let requestUrl, requestOptions;
  const reader = createCommunityReader({
    apiUrl:'https://api.example.com',
    fetcher:async (url, opts) => {
      requestUrl = new URL(url);requestOptions=opts;
      return {ok:true,json:async()=>({games:[
        {id:'game_12345678',title:'Good',playUrl:'https://games.example.com/play'},
        {id:'bad',title:'Bad',playUrl:'javascript:alert(1)'}]})};
    }
  });
  const result = await reader.list({query:'hero',genre:'visual-novel',limit:5});
  assert.equal(result.games.length,1);
  assert.equal(requestUrl.pathname,'/v1/games');
  assert.equal(requestUrl.searchParams.get('q'),'hero');
  assert.equal(requestUrl.searchParams.get('genre'),'visual-novel');
  assert.equal(requestOptions.credentials,'omit');
});

test('disconnected community reader gives a retryable message without transport internals', async () => {
  const reader = createCommunityReader({apiUrl:'https://catalog.invalid', fetcher:() => {throw Error('fixture transport');}});
  await assert.rejects(reader.list(), /检查网络后重试.*离线游玩/);
});
