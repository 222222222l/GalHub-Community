import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSearchRss,searchWeb} from '../server/research.mjs';
test('public research requires explicit permission and returns bounded plain source data',async()=>{
 await assert.rejects(searchWeb({agent:{enabled:true}},{query:'test'}),e=>e.status===403);
 const xml='<rss><item><title>&lt;b&gt;Title&lt;/b&gt;</title><link>https://example.com/?a=1&amp;b=2</link><description><![CDATA[<script>untrusted</script>snippet]]></description></item><item><title>bad</title><link>javascript:alert(1)</link></item></rss>';
 const items=parseSearchRss(xml);assert.equal(items.length,1);assert.equal(items[0].url,'https://example.com/?a=1&b=2');assert.equal(items[0].snippet,'untrustedsnippet');
});
