import test from "node:test";
import assert from "node:assert/strict";
const { parse, cut } = await import("../engine.mjs").catch((e) => {
  if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
  return {};
});
const raw = `1
00:01:21,900 --> 00:01:24,020
It cut costs in half.

2
00:01:24,500 --> 00:01:27,300
But only on one route.`;
test("Keep the exact words, start at zero and flag a caveat outside the cut", () => {
  assert.ok(parse, "Need SRT parser");
  const c = cut(parse(raw), 0, 0);
  assert.equal(
    c.srt,
    "1\n00:00:00,000 --> 00:00:02,120\nIt cut costs in half.\n",
  );
  assert.deepEqual(
    c.flags.map((x) => x.index),
    [1],
  );
});
test("Catch the qualifier even if a guest pauses to say Yeah first", () => {
  const cues = parse(
    raw.replace("But only", "Yeah.").replace("Yeah. on one route.", "Yeah.") +
      "\n\n3\n00:01:27,450 --> 00:01:29,000\nOnly on our pilot route.",
  );
  assert.deepEqual(
    cut(cues, 0, 0).flags.map((x) => x.index),
    [2],
  );
  assert.equal(parse(cut(cues, 0, 2).srt)[2].start, 5550);
});
test("Preserve CRLF input and multiline text; reject ill-formed ranges", () => {
  const c = parse(
    ("\uFEFF" + raw.replace("half.", "half.\nReally.")).replaceAll(
      "\n",
      "\r\n",
    ),
  );
  assert.equal(c[0].text, "It cut costs in half.\nReally.");
  assert.throws(() => cut(c, 1, 0));
  assert.throws(() => parse(raw.replace("24,500", "23,500")));
  assert.throws(() => parse("wrong"));
  assert.equal(
    cut(
      parse(raw.replace("24,500", "34,500").replace("27,300", "37,300")),
      0,
      0,
    ).flags.length,
    0,
  );
});
test("Find missing question and clear flags on inclusion", () => {
  const c = parse(raw.replace("half.", "half?"));
  assert.equal(cut(c, 1, 1).flags[0].index, 0);
  assert.deepEqual(cut(c, 0, 1).flags, []);
});
