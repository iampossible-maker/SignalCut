import { serve } from "./server.mjs";
import { chromium } from "playwright";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const server = serve(":memory:").listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 840 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(3500);
  const click = (text) =>
    p.getByRole("button", { name: text, exact: true }).click();
  await p.goto("http://127.0.0.1:" + server.address().port);
  await p
    .getByText("Only for the downtown route.", { exact: true })
    .first()
    .waitFor();
  await click("Include through 05");
  await p.getByText("No boundary cues flagged").waitFor();
  await p.reload();
  await p.getByText("No boundary cues flagged").waitFor();
  const download = p.waitForEvent("download");
  await click("Export SRT");
  const srt = readFileSync(await (await download).path(), "utf8");
  assert.ok(
    srt.includes("Only for the downtown route.") &&
      srt.startsWith("1\n00:00:00,000"),
  );
  await click("Import SRT");
  await p.locator("textarea").fill("not a transcript");
  await click("Open transcript");
  await p.getByText(/Invalid SRT/).waitFor();
  await p.locator("textarea").fill(srt);
  await click("Open transcript");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Browser passed: repair, reload, export, malformed + valid import, mobile width, no page errors",
  );
} finally {
  await browser.close();
  server.close();
}
