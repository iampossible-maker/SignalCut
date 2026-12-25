import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
test("A saved edit survives a new connection, and stale tabs cannot overwrite it", async (t) => {
  const { serve } = await import("../server.mjs").catch((e) => {
    if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
    return {};
  });
  assert.ok(serve, "Need persistent API");
  const s = serve(":memory:").listen(0, "127.0.0.1");
  t.after(() => s.close());
  await once(s, "listening");
  const base = `http://127.0.0.1:${s.address().port}/api`;
  const post = (path, obj) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(obj),
    });
  let x = await (
    await post("", {
      name: "Demo",
      raw: "1\n00:00:01,000 --> 00:00:02,000\nYes.",
    })
  ).json();
  assert.equal(x.cues.length, 1);
  let body = { a: 0, b: 0, rev: x.rev };
  assert.equal((await post("/" + x.id, body)).status, 200);
  assert.equal((await post("/" + x.id, body)).status, 409);
  assert.equal((await (await fetch(base + "/" + x.id)).json()).rev, 1);
  assert.equal((await post("", { name: "Bad", raw: "invalid" })).status, 400);
  assert.equal(
    (await post("/" + x.id, { ...body, rev: 1, b: 99 })).status,
    400,
  );
  assert.equal((await fetch(base + "/../server.mjs")).status, 404);
});
