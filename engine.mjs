function millis(t) {
  const m = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(t);
  if (!m) throw Error("Expected HH:MM:SS,mmm");
  return +m[1] * 3600000 + +m[2] * 60000 + +m[3] * 1000 + +m[4];
}
export function stamp(n) {
  return (
    [
      Math.floor(n / 3600000),
      Math.floor(n / 60000) % 60,
      Math.floor(n / 1000) % 60,
    ]
      .map((v) => String(v).padStart(2, "0"))
      .join(":") +
    "," +
    String(n % 1000).padStart(3, "0")
  );
}
export function parse(raw) {
  let last = 0;
  return raw
    .trim()
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((block, i) => {
      let [num, line, ...rest] = block.split("\n");
      const ts = line?.trim().split(/\s+-->\s+/);
      if (
        !/^\d+$/.test(num.trim()) ||
        ts?.length !== 2 ||
        !rest.join("").trim()
      )
        throw Error(
          `Invalid SRT block ${i + 1}. Include a number, time range and caption.`,
        );
      const [start, end] = ts.map(millis);
      if (start < last || end <= start)
        throw Error(`Check timing or overlap at block ${i + 1}`);
      last = end;
      return { start, end, text: rest.join("\n") };
    });
}
export function cut(cues, a, b) {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < 0 ||
    b < a ||
    b >= cues.length
  )
    throw Error("Invalid range");
  const offset = cues[a].start,
    flags = [];
  for (const index of [a - 1, b + 1, b + 2]) {
    const cue = cues[index];
    if (!cue) continue;
    const before = index < a;
    const gap = before ? offset - cue.end : cue.start - cues[b].end;
    if (gap > 8000) continue;
    const text = cue.text.replace(
      /^(?:<[^>]+>|[\s"“–-]|(?:host|guest|speaker \d+):)+/gi,
      "",
    );
    if (before) {
      if (/\?\s*$/.test(text))
        flags.push({ index, reason: "Question left out" });
      else if (
        /^(?:if|unless|assuming|for this|in this|only|provided)\b/i.test(
          text,
        ) ||
        /[,;:]$/.test(text)
      )
        flags.push({ index, reason: "Setup left out" });
    } else if (
      /^(?:but|except|only|unless|however|actually|although|to be clear|that said|i mean|not|in fact|to clarify|the catch|correction|as long as)\b/i.test(
        text,
      )
    )
      flags.push({ index, reason: "Possible qualification" });
  }
  const srt = cues
    .slice(a, b + 1)
    .map(
      ({ start, end, text }, i) =>
        `${i + 1}\n${stamp(start - offset)} --> ${stamp(end - offset)}\n${text}\n`,
    )
    .join("\n");
  return { flags, srt, duration: cues[b].end - offset };
}
