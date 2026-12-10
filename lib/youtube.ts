// YouTube's own rules, checked in code so the app never trusts the AI to respect them.

export type Issue = { level: "error" | "warn"; message: string };

export const LIMITS = {
  title: 100, // YouTube rejects longer titles
  titleMobileHint: 70, // approximate: longer titles are often cut in phone search results
  description: 5000, // YouTube rejects longer descriptions
  descriptionFold: 150, // approximate: text shown before "...more"
  hashtagsIgnoredAbove: 60, // above this YouTube ignores every hashtag on the video
  hashtagsAboveTitle: 3, // the first three appear above the title
} as const;

const ID = /^[\w-]{11}$/;

/** Accepts watch, youtu.be, shorts and embed links, or a bare 11-character id. */
export function parseVideoId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s.startsWith("http") ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = url.searchParams.get("v");
    const m = url.pathname.match(/^\/(shorts|embed|live)\/([\w-]{11})/);
    if (!id && m) id = m[2];
  }
  return id && ID.test(id) ? id : null;
}

export function checkTitle(title: string): Issue[] {
  const t = title.trim();
  const issues: Issue[] = [];
  if (!t) issues.push({ level: "error", message: "Title is empty." });
  if (t.length > LIMITS.title) issues.push({ level: "error", message: `Over YouTube's ${LIMITS.title}-character limit (${t.length}).` });
  else if (t.length > LIMITS.titleMobileHint) issues.push({ level: "warn", message: "May be cut off in phone search results." });
  if (/[<>]/.test(t)) issues.push({ level: "error", message: "YouTube does not allow < or > in titles." });
  return issues;
}

export function checkDescription(description: string): Issue[] {
  const issues: Issue[] = [];
  if (description.length > LIMITS.description) issues.push({ level: "error", message: `Over YouTube's ${LIMITS.description}-character limit (${description.length}).` });
  if (/[<>]/.test(description)) issues.push({ level: "error", message: "YouTube does not allow < or > in descriptions." });
  return issues;
}

/** "#Horror Film" -> "#HorrorFilm". Returns null if nothing usable is left. */
export function normalizeHashtag(raw: string): string | null {
  const body = raw.replace(/^#+/, "").replace(/[^\p{L}\p{M}\p{N}_]/gu, "");
  return body ? `#${body}` : null;
}

/** Splits on spaces/commas, normalises, removes duplicates (case-insensitive). */
export function checkHashtags(input: string | string[]): { tags: string[]; issues: Issue[] } {
  const parts = Array.isArray(input) ? input : input.split(/[\s,]+/);
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const p of parts) {
    const tag = normalizeHashtag(p);
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      tags.push(tag);
    }
  }
  const issues: Issue[] = [];
  if (tags.length > LIMITS.hashtagsIgnoredAbove)
    issues.push({ level: "error", message: `More than ${LIMITS.hashtagsIgnoredAbove} hashtags: YouTube would ignore all of them.` });
  else if (tags.length > 15) issues.push({ level: "warn", message: "More than 15 hashtags reads as spam; keep the strongest." });
  return { tags, issues };
}

/** The part of the description most viewers see without tapping "...more". */
export function aboveFold(description: string): string {
  const firstLines = description.split("\n").slice(0, 2).join("\n");
  return firstLines.length > LIMITS.descriptionFold ? `${firstLines.slice(0, LIMITS.descriptionFold).trimEnd()}…` : firstLines;
}

export const thumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
