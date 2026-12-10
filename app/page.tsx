/* eslint-disable @next/next/no-img-element -- YouTube thumbnails, no image optimisation needed */
"use client";

import { useMemo, useState } from "react";
import { ReleaseSchema, RELEASE_DESCRIPTION_MAX, encodeRelease, type Release } from "@/lib/release";
import { LIMITS, aboveFold, checkDescription, checkHashtags, checkTitle, parseVideoId, thumbnail, type Issue } from "@/lib/youtube";

type Kind = "song" | "film";
type TitleIdea = { angle: string; title: string; why: string };
type Video = { id: string; title: string; author: string } | null;
type Row = { a: string; b: string };

const DEFAULT_CREDITS: Record<Kind, Row[]> = {
  film: [{ a: "Director", b: "" }, { a: "Writer", b: "" }, { a: "Cast", b: "" }],
  song: [{ a: "Artist", b: "" }, { a: "Producer", b: "" }, { a: "Mix & master", b: "" }],
};

const REPO = "https://github.com/dex-mishra/MoonDevs_Task";

const input =
  "w-full rounded-xl border border-border bg-field px-3 py-2.5 text-base text-ink placeholder:text-muted/70 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-soft";
const btnPrimary =
  "inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 font-semibold text-black shadow-glow-yellow transition hover:bg-brand-600 disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center gap-2 rounded-xl border border-border bg-white/5 px-4 py-2 font-medium text-ink transition hover:bg-neutral-bg disabled:opacity-50";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

function Pill({ tone, children }: { tone: "danger" | "warning" | "success" | "neutral"; children: React.ReactNode }) {
  const tones = {
    danger: "bg-danger-bg text-danger-fg",
    warning: "bg-warning-bg text-warning-fg",
    success: "bg-success-bg text-success-fg",
    neutral: "bg-neutral-bg text-muted",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${tones[tone]}`}>{children}</span>;
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-danger-bg px-3 py-2 text-sm font-medium text-danger-fg">
      {children}
    </p>
  );
}

function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {issues.map((i) => (
        <Pill key={i.message} tone={i.level === "error" ? "danger" : "warning"}>
          {i.level === "error" ? "Must fix: " : "Heads up: "}
          {i.message}
        </Pill>
      ))}
    </div>
  );
}

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`font-mono text-sm ${n > max ? "font-semibold text-danger-fg" : "text-muted"}`}>{n}/{max}</span>;
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1200)))}
      className={btnSecondary}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

function Card({ step, title, hint, children }: { step: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="bg-surface rounded-card border border-border p-5 shadow-card sm:p-7">
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500 font-mono text-xs font-bold text-black shadow-glow-yellow">{step}</span>
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Rows({ rows, setRows, a, b, max }: { rows: Row[]; setRows: (r: Row[]) => void; a: string; b: string; max: number }) {
  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <input aria-label={a} className={`${input} w-2/5`} placeholder={a} value={r.a} onChange={(e) => set(i, "a", e.target.value)} />
          <input aria-label={b} className={input} placeholder={b} value={r.b} onChange={(e) => set(i, "b", e.target.value)} />
          <button
            type="button"
            aria-label="Remove row"
            onClick={() => setRows(rows.filter((_, j) => j !== i))}
            className="shrink-0 rounded-xl px-3 text-muted hover:bg-neutral-bg hover:text-ink"
          >
            ✕
          </button>
        </div>
      ))}
      {rows.length < max && (
        <button type="button" onClick={() => setRows([...rows, { a: "", b: "" }])} className="text-sm font-semibold text-ink underline-offset-4 hover:underline">
          + Add row
        </button>
      )}
    </div>
  );
}

function TopBar() {
  return (
    <nav className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 bg-surface rounded-2xl border border-border px-3 py-2 shadow-card">
        <img src="/brand/logo.png" alt="The Moon Devs" className="h-8 w-8 invert" />
        <span className="font-bold">Release Kit</span>
        <span className="hidden text-sm text-muted sm:inline">for TheMoonDevs</span>
      </div>
      <div className="bg-surface rounded-2xl border border-border p-1.5 shadow-card">
        <a href={REPO} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-brand-500 px-4 py-1.5 text-sm font-semibold text-black shadow-glow-yellow hover:bg-brand-600">
          View code
        </a>
      </div>
    </nav>
  );
}

export default function Home() {
  const [kind, setKind] = useState<Kind>("film");
  const [videoUrl, setVideoUrl] = useState("");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [video, setVideo] = useState<Video>(null);
  const [ideas, setIdeas] = useState<TitleIdea[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagText, setTagText] = useState("");

  const [credits, setCredits] = useState<Row[]>(DEFAULT_CREDITS.film);
  const [links, setLinks] = useState<Row[]>([]);
  const [releaseUrl, setReleaseUrl] = useState("");
  const [releaseError, setReleaseError] = useState("");

  const [passcode, setPasscode] = useState("");
  const [announce, setAnnounce] = useState<{ state: "idle" | "sending" | "done" | "error"; msg?: string }>({ state: "idle" });

  const hashtags = useMemo(() => checkHashtags(tagText), [tagText]);
  const videoId = video?.id ?? parseVideoId(videoUrl);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await post<{ video: Video; kit: { titles: TitleIdea[]; description: string; hashtags: string[] } }>("/api/generate", {
        kind,
        topic,
        videoUrl: videoUrl.trim() || undefined,
      });
      setVideo(data.video);
      setIdeas(data.kit.titles);
      setTitle(data.kit.titles[0]?.title ?? "");
      setDescription(data.kit.description);
      setTagText(data.kit.hashtags.join(" "));
      setReleaseUrl("");
      setAnnounce({ state: "idle" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function buildRelease(): Release | null {
    if (!videoId) {
      setReleaseError("Add the YouTube link in step 1 first.");
      return null;
    }
    const candidate = {
      videoId,
      kind,
      title: title.trim(),
      description: description.length > RELEASE_DESCRIPTION_MAX ? `${description.slice(0, RELEASE_DESCRIPTION_MAX - 1).trimEnd()}…` : description,
      hashtags: hashtags.tags.slice(0, 15),
      credits: credits.filter((c) => c.a.trim() && c.b.trim()).map((c) => ({ role: c.a, name: c.b })),
      links: links.filter((l) => l.a.trim() && l.b.trim()).map((l) => ({ label: l.a, url: l.b.trim() })),
    };
    const parsed = ReleaseSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setReleaseError(issue.path[0] === "links" ? "Each link needs a label and a full https:// address." : `Check the ${String(issue.path[0])}: ${issue.message}`);
      return null;
    }
    setReleaseError("");
    return parsed.data;
  }

  function createPage() {
    const r = buildRelease();
    if (r) setReleaseUrl(`${window.location.origin}/release?d=${encodeRelease(r)}`);
  }

  async function sendToTelegram() {
    const r = buildRelease();
    if (!r) return;
    setAnnounce({ state: "sending" });
    try {
      await post("/api/announce", { passcode, release: r });
      setAnnounce({ state: "done", msg: "Posted to the Telegram channel." });
    } catch (err) {
      setAnnounce({ state: "error", msg: (err as Error).message });
    }
  }

  const titleIssues = checkTitle(title);
  const youtubeCopy = `${description}\n\n${hashtags.tags.join(" ")}`.trim();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
      <TopBar />

      <header className="mb-10 mt-14 sm:mt-20">
        <h1 className="on-liquid max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">From upload to announcement.</h1>
        <p className="on-liquid mt-4 max-w-2xl text-lg">
          YouTube titles, a description and hashtags checked against YouTube&apos;s own rules, a release page, and a Telegram post. One flow, for your song or short film.
        </p>
      </header>

      <div className="space-y-5">
        <Card step="1" title="What are you releasing?" hint="The more specific you are, the better the titles.">
          <form onSubmit={generate} className="space-y-4">
            <div role="radiogroup" aria-label="Kind" className="inline-flex rounded-xl bg-neutral-bg p-1">
              {(["film", "song"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => {
                    setKind(k);
                    if (credits.every((c) => !c.b)) setCredits(DEFAULT_CREDITS[k]);
                  }}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${kind === k ? "bg-brand-500 text-black" : "text-muted hover:text-ink"}`}
                >
                  {k === "film" ? "Short film" : "Song"}
                </button>
              ))}
            </div>
            <label className="block">
              <span className="text-sm font-semibold">YouTube link</span>
              <span className="ml-2 text-sm text-muted">optional, needed for the release page</span>
              <input className={`${input} mt-1.5`} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtu.be/…" />
            </label>
            <label className="block">
              <span className="text-sm font-semibold">What is it about?</span>
              <textarea
                className={`${input} mt-1.5 min-h-28`}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={1500}
                required
                placeholder="e.g. A psychological horror short: a man alone in his flat starts to believe the flickering bulb above him is watching…"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={loading} className={btnPrimary}>
                {loading ? "Writing… about 15 s" : ideas.length ? "Generate again" : "Generate"} <span aria-hidden>→</span>
              </button>
              {error && <Alert>{error}</Alert>}
            </div>
          </form>
        </Card>

        {ideas.length > 0 && (
          <>
            <Card step="2" title="Pick a title" hint="Five angles. Each says who it hooks and why.">
              <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                <div className="space-y-2">
                  {ideas.map((t) => {
                    const on = title === t.title;
                    return (
                      <button
                        key={t.title}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setTitle(t.title)}
                        className={`block w-full rounded-xl border p-3.5 text-left transition ${on ? "border-accent bg-accent/10 shadow-glow-purple" : "border-border bg-white/[0.03] hover:border-accent/50 hover:bg-white/[0.06]"}`}
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#d9b3ff]">{t.angle}</span>
                          <span className="font-semibold">{t.title}</span>
                          <span className="font-mono text-xs text-muted">{t.title.length}</span>
                        </span>
                        <span className="mt-1 block text-sm text-muted">{t.why}</span>
                      </button>
                    );
                  })}
                  <label className="block pt-3">
                    <span className="flex justify-between text-sm font-semibold">
                      Edit the chosen title <Counter n={title.trim().length} max={LIMITS.title} />
                    </span>
                    <input className={`${input} mt-1.5`} value={title} onChange={(e) => setTitle(e.target.value)} />
                    <Issues issues={titleIssues} />
                  </label>
                </div>

                <div>
                  <p className="mb-2 text-sm text-muted">How it looks in phone search (approximate)</p>
                  <div className="overflow-hidden rounded-xl border border-border bg-[#0f0f0f]">
                    {videoId ? <img src={thumbnail(videoId)} alt="" className="aspect-video w-full object-cover" /> : <div className="aspect-video w-full bg-neutral-bg" />}
                    <div className="flex gap-3 p-3">
                      <div className="h-9 w-9 shrink-0 rounded-full bg-neutral-bg" />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[15px] font-medium leading-5">{title || "Your title"}</p>
                        <p className="mt-1 truncate text-xs text-muted">{video?.author || "Your channel"} · just now</p>
                      </div>
                    </div>
                  </div>
                  {hashtags.tags.length > 0 && (
                    <p className="mt-3 text-sm text-muted">
                      Above the title on the watch page: <span className="font-medium text-ink">{hashtags.tags.slice(0, LIMITS.hashtagsAboveTitle).join(" ")}</span>
                    </p>
                  )}
                </div>
              </div>
            </Card>

            <Card step="3" title="Description and hashtags" hint="Edit freely. The checks update as you type.">
              <div className="space-y-4">
                <label className="block">
                  <span className="flex justify-between text-sm font-semibold">
                    Description <Counter n={description.length} max={LIMITS.description} />
                  </span>
                  <textarea className={`${input} mt-1.5 min-h-48`} value={description} onChange={(e) => setDescription(e.target.value)} />
                  <Issues issues={checkDescription(description)} />
                </label>
                <div className="rounded-xl border border-dashed border-accent/40 bg-field p-3">
                  <p className="mb-1 text-sm text-muted">What most viewers see before &quot;…more&quot;</p>
                  <p className="whitespace-pre-line">{aboveFold(description) || "—"}</p>
                </div>
                <label className="block">
                  <span className="flex justify-between text-sm font-semibold">
                    Hashtags, most important first <Counter n={hashtags.tags.length} max={15} />
                  </span>
                  <input className={`${input} mt-1.5`} value={tagText} onChange={(e) => setTagText(e.target.value)} />
                  <Issues issues={hashtags.issues} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={title} label="Copy title" />
                  <CopyButton text={youtubeCopy} label="Copy description + hashtags" />
                </div>
              </div>
            </Card>

            <Card step="4" title="Release page" hint="One shareable page with the player, credits and links.">
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-sm font-semibold">Credits</p>
                  <Rows rows={credits} setRows={setCredits} a="Role" b="Name" max={12} />
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold">Links</p>
                  <Rows rows={links} setRows={setLinks} a="Instagram" b="https://…" max={6} />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="button" onClick={createPage} className={btnPrimary}>
                  Create release page <span aria-hidden>→</span>
                </button>
                {releaseUrl && (
                  <>
                    <Pill tone="success">Page ready</Pill>
                    <a href={releaseUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
                      Open page ↗
                    </a>
                    <CopyButton text={releaseUrl} label="Copy link" />
                  </>
                )}
              </div>
              {releaseError && (
                <div className="mt-3">
                  <Alert>{releaseError}</Alert>
                </div>
              )}
              {description.length > RELEASE_DESCRIPTION_MAX && (
                <p className="mt-3 text-sm text-muted">The page shows the first {RELEASE_DESCRIPTION_MAX} characters of the description; the full text stays on YouTube.</p>
              )}
            </Card>

            <Card step="5" title="Announce on Telegram" hint="Posts the title, the opening lines, the video and the release page to the channel.">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="password"
                  aria-label="Passcode"
                  className={`${input} max-w-xs`}
                  placeholder="Passcode"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete="off"
                />
                <button type="button" onClick={sendToTelegram} disabled={announce.state === "sending" || !passcode} className={btnPrimary}>
                  {announce.state === "sending" ? "Posting…" : "Post to Telegram"} <span aria-hidden>→</span>
                </button>
                {announce.state === "done" && <Pill tone="success">{announce.msg}</Pill>}
              </div>
              {announce.state === "error" && (
                <div className="mt-3">
                  <Alert>{announce.msg}</Alert>
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 pb-4 text-sm text-muted">
        <span className="bg-surface rounded-full border border-border px-3 py-1">Built by DEX for The Moon Devs challenge</span>
        <span className="bg-surface rounded-full border border-border px-3 py-1">Titles by Gemini · YouTube limits checked in code</span>
      </footer>
    </main>
  );
}
