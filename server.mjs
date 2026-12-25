import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { parse, cut } from "./engine.mjs";
const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.js", ["dist/app.js", "text/javascript"]],
  ["/style.css", ["style.css", "text/css"]],
]);
export function serve(path) {
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE IF NOT EXISTS episodes (id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,cues TEXT,a INTEGER,b INTEGER,rev INTEGER DEFAULT 0)",
  );
  const get = (id) => {
    const row = db.prepare("SELECT * FROM episodes WHERE id=?").get(id);
    if (!row) return null;
    const cues = JSON.parse(row.cues);
    return { ...row, cues, ...cut(cues, row.a, row.b) };
  };
  return createServer(async (req, res) => {
    const send = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    try {
      const host = req.headers.host;
      if (
        !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ||
        (req.headers.origin && req.headers.origin !== `http://${host}`)
      )
        return send(403, { error: "Local access only" });
      const url = req.url.split("?")[0];
      if (req.method === "GET" && files.has(url)) {
        const [file, mime] = files.get(url);
        const data = readFileSync(new URL(file, import.meta.url));
        res.writeHead(200, { "Content-Type": mime + "; charset=utf-8" });
        return res.end(data);
      }
      const match = /^\/api(?:\/(\d+))?$/.exec(url);
      if (!match) return send(404, { error: "Not found" });
      const id = Number(match[1]);
      const row = match[1] ? get(id) : null;
      if (match[1] && !row) return send(404, { error: "Episode not found" });
      if (req.method === "GET")
        return send(
          200,
          row ||
            db.prepare("SELECT id,name FROM episodes ORDER BY id DESC").all(),
        );
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json"
      )
        return send(415, { error: "Expected JSON" });
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2000000)
          return send(413, {
            error: "Use a smaller transcript (2 MB request limit)",
          });
        chunks.push(chunk);
      }
      const { raw, name, a, b, rev } = JSON.parse(
        Buffer.concat(chunks).toString(),
      );
      if (!row) {
        if (typeof raw !== "string" || typeof name !== "string" || !name.trim())
          throw Error("Provide a title and a transcript");
        const cues = parse(raw);
        if (cues.length > 10000) throw Error("Max 10,000 cues");
        const result = db
          .prepare("INSERT INTO episodes(name,cues,a,b) VALUES(?,?,?,?)")
          .run(
            name.trim().slice(0, 100),
            JSON.stringify(cues),
            0,
            Math.min(2, cues.length - 1),
          );
        return send(201, get(result.lastInsertRowid));
      }
      cut(row.cues, a, b);
      if (
        !Number.isInteger(rev) ||
        !db
          .prepare("UPDATE episodes SET a=?,b=?,rev=rev+1 WHERE id=? AND rev=?")
          .run(a, b, id, rev).changes
      )
        return send(409, {
          error: "Another tab saved first. Reload before editing.",
        });
      return send(200, get(id));
    } catch (e) {
      if (e.code || e instanceof SyntaxError || e instanceof TypeError)
        return send(400, { error: "Could not process request" });
      send(400, { error: e.message });
    }
  }).on("close", () => db.close());
}
if (import.meta.main) {
  const port = Number(process.env.PORT || 4173);
  serve(process.env.DB || "cuts.sqlite").listen(port, "127.0.0.1", () =>
    console.log(`SignalCut: http://127.0.0.1:${port}`),
  );
}
