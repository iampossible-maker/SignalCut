import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
type Episode = {
  id: number;
  name: string;
  a: number;
  b: number;
  rev: number;
  cues: { start: number; end: number; text: string }[];
  flags: { index: number; reason: string }[];
  duration: number;
  srt: string;
};
const num = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 23);
const demo = {
  name: "The last mile · Fictional demo",
  raw: `1
00:00:08,000 --> 00:00:11,400
We used to send a driver for every order.

2
00:00:11,800 --> 00:00:15,200
Then we tried one pickup window per neighborhood.

3
00:00:15,500 --> 00:00:18,200
We cut delivery costs in half.

4
00:00:18,400 --> 00:00:19,000
Yeah.

5
00:00:19,200 --> 00:00:21,500
Only for the downtown route.

6
00:00:21,800 --> 00:00:25,200
Out in the suburbs, it actually cost us more.

7
00:00:25,800 --> 00:00:28,200
What made the difference?

8
00:00:28,600 --> 00:00:32,500
Downtown, we could walk three orders into one building.

9
00:00:32,800 --> 00:00:36,800
In the suburbs those stops were miles apart.`,
};
async function api(path = "", payload?: unknown) {
  const r = await fetch(
    "/api" + path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
function App() {
  const [ep, set] = useState<Episode>(),
    [list, library] = useState<Pick<Episode, "id" | "name">[]>([]),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [raw, paste] = useState(""),
    [name, title] = useState(""),
    [prev, undo] = useState<number[]>(),
    [q, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  async function attempt(fn: () => Promise<void>) {
    warn("");
    lock(true);
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function load(id?: number) {
    const items = await api();
    library(items);
    const x = await api("/" + (id || items[0].id));
    set(x);
    localStorage.setItem("episode", String(x.id));
    undo(undefined);
    search("");
  }
  useEffect(() => {
    attempt(async () => {
      const items = await api();
      if (!items.length) await api("", demo);
      await load(
        items.find(
          (x: Episode) => String(x.id) === localStorage.getItem("episode"),
        )?.id,
      );
    });
  }, []);
  if (!ep) return <p role="status">{error || "Opening transcript…"}</p>;
  const { a, b, cues, flags, id, rev } = ep;
  const move = (start: number, end: number) =>
    attempt(async () => {
      const result = await api("/" + id, { a: start, b: end, rev });
      undo([a, b]);
      set(result);
    });
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([ep.srt], { type: "text/plain" }));
    link.download = `signalcut-${id}-${a + 1}-${b + 1}.srt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <>
      <header>
        <strong>
          <i>◩</i> SignalCut
        </strong>
        <span> / &nbsp; Context editor</span>
        <small role="status">
          {busy ? "Saving…" : error ? "Check edit" : "●  Saved locally"}
        </small>
        <button
          disabled={busy}
          onClick={() => {
            warn("");
            dialog.current?.showModal();
          }}
        >
          Import SRT
        </button>
      </header>
      {error && !dialog.current?.open && <p role="alert">{error}</p>}
      <main>
        <section>
          <div className="tools">
            <select
              aria-label="Episode"
              disabled={busy}
              value={id}
              onChange={(e) => attempt(() => load(+e.target.value))}
            >
              {list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <input
              placeholder="Find a line…"
              aria-label="Find a line"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="meta">
            Source · {cues.length} cues{" "}
            <span>Set the first and last line with In / Out</span>
          </div>
          <div className="lines">
            {cues.map((c, i) => {
              if (!c.text.toLowerCase().includes(q.toLowerCase())) return null;
              return (
                <div
                  key={i}
                  className={
                    "row " +
                    (i >= a && i <= b
                      ? "chosen"
                      : flags.some((f) => f.index === i)
                        ? "omitted"
                        : "")
                  }
                >
                  <small>
                    {num(i + 1)} <br />
                    {clock(c.start).slice(0, 8)}
                  </small>
                  <div>{c.text}</div>
                  <div className="pair">
                    <button
                      aria-label={`Start at ${i + 1}`}
                      aria-pressed={i === a}
                      disabled={busy}
                      onClick={() => move(i, Math.max(i, b))}
                    >
                      In
                    </button>
                    <button
                      aria-label={`End at ${i + 1}`}
                      aria-pressed={i === b}
                      disabled={busy}
                      onClick={() => move(Math.min(a, i), i)}
                    >
                      Out
                    </button>
                  </div>
                </div>
              );
            })}
            {!cues.some((c) =>
              c.text.toLowerCase().includes(q.toLowerCase()),
            ) && (
              <p>No matching captions. Clear the search to see all lines.</p>
            )}
          </div>
        </section>
        <aside>
          <div className="meta">
            Clip preview <span>{(ep.duration / 1000).toFixed(2)} s</span>
          </div>
          <div className="strip">
            {Array.from({ length: Math.min(70, cues.length) }, (_, i) => {
              const width = cues.length / 70;
              const j = cues.length > 70 ? Math.floor(i * width) : i;
              return (
                <b
                  key={i}
                  className={
                    j <= b && (cues.length > 70 ? (i + 1) * width > a : j >= a)
                      ? "on"
                      : ""
                  }
                />
              );
            })}
          </div>
          <small>
            {clock(cues[a].start)} → {clock(cues[b].end)}
          </small>
          <blockquote>
            {cues
              .slice(a, b + 1)
              .map((c) => c.text)
              .join(" ")}
          </blockquote>
          <div className={flags.length ? "flag" : "clear"}>
            {flags.length ? (
              flags.map((f) => (
                <article key={f.index}>
                  <strong>
                    {f.reason} · {num(f.index + 1)}
                  </strong>
                  <p>{cues[f.index].text}</p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      move(Math.min(a, f.index), Math.max(b, f.index))
                    }
                  >
                    Include {f.index < a ? "from" : "through"}{" "}
                    {num(f.index + 1)}
                  </button>
                </article>
              ))
            ) : (
              <strong>No boundary cues flagged</strong>
            )}
          </div>
          <p className="hint">
            Checks nearby English phrases, not meaning. Review the surrounding
            lines before exporting.
          </p>
          <div className="actions">
            <button
              disabled={busy || !prev}
              onClick={() => prev && move(prev[0], prev[1])}
            >
              Undo / redo
            </button>
            <button className="primary" disabled={busy} onClick={download}>
              Export SRT
            </button>
          </div>
          <details>
            <summary>Inspect retimed captions</summary>
            <pre>{ep.srt}</pre>
          </details>
        </aside>
      </main>
      <dialog ref={dialog} onClose={() => warn("")}>
        <h2>Import transcript</h2>
        <p>
          Choose a UTF-8 .srt or paste numbered captions. Saved on this
          computer, never sent to a model.
        </p>
        <input
          aria-label="Choose file"
          type="file"
          accept=".srt"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              title(f.name);
              paste(await f.text());
            }
          }}
        />
        <input
          aria-label="Title"
          placeholder="Episode title"
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <textarea
          aria-label="SRT"
          placeholder="Paste SRT here"
          value={raw}
          onChange={(e) => paste(e.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button onClick={() => dialog.current?.close()}>Cancel</button>
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              attempt(async () => {
                const item = await api("", {
                  name: name || "Untitled episode",
                  raw,
                });
                await load(item.id);
                dialog.current?.close();
                paste("");
                title("");
              })
            }
          >
            Open transcript
          </button>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
