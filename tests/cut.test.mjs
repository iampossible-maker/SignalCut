import test from 'node:test'; import assert from 'node:assert/strict';
const {parse,cut}=await import('../engine.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}})
const raw=`1
00:01:21,900 --> 00:01:24,020
It cut costs in half.

2
00:01:24,500 --> 00:01:27,300
But only on one route.`
test('Keep the exact words, start at zero and flag a caveat outside the cut',()=>{assert.ok(parse,'Need SRT parser');const c=cut(parse(raw),0,0);assert.equal(c.srt,'1\n00:00:00,000 --> 00:00:02,120\nIt cut costs in half.\n');assert.deepEqual(c.flags.map(x=>x.index),[1])})
