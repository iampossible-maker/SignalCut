# SignalCut

An interview editor can quote someone word for word and still get the story wrong. SignalCut shows what sits just outside a subtitle cut. It never rewrites a guest or claims that a clip is accurate.

## Run locally

Tested with Node 25.8.1 and npm. From this folder:

```sh
npm ci
npm start
```

Visit http://127.0.0.1:4173. On first use a fictional interview loads. Try **Include through 05**. Read line six and decide whether it also belongs. Use Out to include it. Inspect the timestamps and export a clip-relative SRT. The source audio or video should be trimmed separately to the exact boundaries shown. No media is uploaded or rendered.

## Use your own transcript

Import a UTF-8 SRT file or paste numbered blocks separated by blank lines. Use HH:MM:SS,mmm --> HH:MM:SS,mmm with increasing, non-overlapping intervals. Limit: 10,000 cues and a 2 MB JSON request. In and Out select a continuous interval; crossing a boundary resets to one cue. Search filters the display, never the export. Undo/redo toggles the two most recent selections in the active view. The episode menu reopens past imports.

## What happens behind the screen

- React and TypeScript handle the editor. A local Node HTTP server parses source timestamps once at import, stores the original cue text and times in SQLite and computes warnings and exports from source cues, not preview text.
- GET /api lists episodes. POST /api creates one from `{name,raw}`. GET /api/:id returns its current cut. POST /api/:id accepts `{a,b,rev}` with zero-based inclusive endpoints. A conditional update returns 409 if another tab saved first. Reload to get its version.
- A rule checks the preceding cue and the next two within eight seconds of the selection for English question, setup or contrast markers. It can miss context, especially across longer pauses, or flag unrelated sentences. The user decides. The strip represents cue positions, not time or audio amplitude.
- Export subtracts the first selected start in integer milliseconds, preserving internal pauses. Caption bodies keep their wording and line breaks; numbering and line endings are normalized.
- Single-user only. Loopback binding, host and origin checks, static allowlist, no analytics or model calls. Transcripts persist unencrypted in `cuts.sqlite` on this machine. Stop the server and remove that file to clear all episodes. Set DB to a different path for a separate workspace. Do not expose this server publicly. Large transcripts currently round-trip in full on each edit.

## Verify

```sh
npm test
npx playwright install chromium --only-shell
npm run e2e
```

The browser test uses an isolated in-memory database. For a reproducible missed-caveat regression, compare the failing test commit 2f31429 and its fix dc8d7ce. The first pass only checked the immediately following caption for “but.” A short acknowledgment hid the qualification. The fix widens the window without silently expanding the clip.

## Build disclosure

Hermes Agent proposed the product in response to a podcast host's internship brief, implemented it, wrote and ran the tests and generated the review walkthrough. The sample is fictional. The agent was used for development, not at runtime. The demonstration distinguishes actual instructions from the agent's own test cases.
