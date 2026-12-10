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

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs">
      {issues.map((i) => (
        <li key={i.message} className={i.level === "error" ? "text-red-400" : "text-amber-300"}>
          {i.level === "error" ? "✕" : "!"} {i.message}
        </li>
      ))}
    </ul>
  );
}

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`font-mono text-xs ${n > max ? "text-red-400" : "text-zinc-500"}`}>{n}/{max}</span>;
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1200)))}
      className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10"
    >
      {done ? "Copied" : label}
    </button>
  );
}

function Card({ step, title, children }: { step: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5 sm:p-6">
      <h2 className="mb-4 flex items-baseline gap-3 text-lg font-semibold">
        <span className="font-mono text-sm text-amber-400">{step}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const input = "w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-amber-400/60";

function Rows({ rows, setRows, a, b, max }: { rows: Row[]; setRows: (r: Row[]) => void; a: string; b: string; max: number }) {
  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <input className={`${input} w-2/5`} placeholder={a} value={r.a} onChange={(e) => set(i, "a", e.target.value)} />
          <input className={input} placeholder={b} value={r.b} onChange={(e) => set(i, "b", e.target.value)} />
          <button type="button" aria-label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="px-2 text-zinc-500 hover:text-red-400">
            ✕
          </button>
        </div>
      ))}
      {rows.length < max && (
        <button type="button" onClick={() => setRows([...rows, { a: "", b: "" }])} className="text-xs text-amber-300 hover:underline">
          + Add
        </button>
      )}
    </div>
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
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-amber-400">Release Kit</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">From upload to announcement in one place.</h1>
          <p className="mt-3 max-w-2xl text-zinc-400">
            Paste a song or short film, get YouTube titles, a description and hashtags checked against YouTube&apos;s own rules, turn the best into a
            release page, and post it to Telegram.
          </p>
        </header>

        <div className="space-y-6">
          <Card step="01" title="What are you releasing?">
            <form onSubmit={generate} className="space-y-4">
              <div className="flex gap-2">
                {(["film", "song"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setKind(k);
                      if (credits.every((c) => !c.b)) setCredits(DEFAULT_CREDITS[k]);
                    }}
                    className={`rounded-full px-4 py-1.5 text-sm ${kind === k ? "bg-amber-400 font-semibold text-black" : "border border-white/15 text-zinc-300"}`}
                  >
                    {k === "film" ? "Short film" : "Song"}
                  </button>
                ))}
              </div>
              <label className="block text-sm">
                <span className="text-zinc-400">YouTube link (optional, but needed for the release page)</span>
                <input className={`${input} mt-1`} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtu.be/…" />
              </label>
              <label className="block text-sm">
                <span className="text-zinc-400">What is it about? The more specific, the better the titles.</span>
                <textarea
                  className={`${input} mt-1 min-h-28`}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  maxLength={1500}
                  required
                  placeholder="e.g. A psychological horror short: a man alone in his flat starts to believe the flickering bulb above him is watching…"
                />
              </label>
              <div className="flex items-center gap-4">
                <button disabled={loading} className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-300 disabled:opacity-60">
                  {loading ? "Writing… (about 15 s)" : ideas.length ? "Generate again" : "Generate"}
                </button>
                {error && <p className="text-sm text-red-400">{error}</p>}
              </div>
            </form>
          </Card>

          {ideas.length > 0 && (
            <>
              <Card step="02" title="Pick a title">
                <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
                  <div className="space-y-2">
                    {ideas.map((t) => (
                      <button
                        key={t.title}
                        type="button"
                        onClick={() => setTitle(t.title)}
                        className={`block w-full rounded-xl border p-3 text-left ${title === t.title ? "border-amber-400/70 bg-amber-400/5" : "border-white/10 hover:border-white/25"}`}
                      >
                        <span className="mr-2 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">{t.angle}</span>
                        <span className="font-medium">{t.title}</span>
                        <span className="ml-2 font-mono text-xs text-zinc-500">{t.title.length}</span>
                        <p className="mt-1 text-xs text-zinc-400">{t.why}</p>
                      </button>
                    ))}
                    <label className="block pt-2 text-sm">
                      <span className="flex justify-between text-zinc-400">
                        Edit the chosen title <Counter n={title.trim().length} max={LIMITS.title} />
                      </span>
                      <input className={`${input} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} />
                      <Issues issues={titleIssues} />
                    </label>
                  </div>

                  <div>
                    <p className="mb-2 text-xs text-zinc-500">How it looks in phone search (approximate)</p>
                    <div className="w-[320px] rounded-xl bg-[#0f0f0f] p-0 text-white ring-1 ring-white/10">
                      {videoId ? (
                        <img src={thumbnail(videoId)} alt="" className="aspect-video w-full rounded-t-xl object-cover" />
                      ) : (
                        <div className="aspect-video w-full rounded-t-xl bg-zinc-800" />
                      )}
                      <div className="flex gap-3 p-3">
                        <div className="h-9 w-9 shrink-0 rounded-full bg-zinc-700" />
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-[15px] leading-5">{title || "Your title"}</p>
                          <p className="mt-1 truncate text-xs text-zinc-400">
                            {video?.author || "Your channel"} · just now
                          </p>
                        </div>
                      </div>
                    </div>
                    {hashtags.tags.length > 0 && (
                      <p className="mt-3 text-xs text-zinc-500">
                        Above the title on the watch page: <span className="text-sky-300">{hashtags.tags.slice(0, LIMITS.hashtagsAboveTitle).join(" ")}</span>
                      </p>
                    )}
                  </div>
                </div>
              </Card>

              <Card step="03" title="Description and hashtags">
                <div className="space-y-4">
                  <label className="block text-sm">
                    <span className="flex justify-between text-zinc-400">
                      Description <Counter n={description.length} max={LIMITS.description} />
                    </span>
                    <textarea className={`${input} mt-1 min-h-48`} value={description} onChange={(e) => setDescription(e.target.value)} />
                    <Issues issues={checkDescription(description)} />
                  </label>
                  <div className="rounded-lg border border-dashed border-white/15 p-3 text-sm">
                    <p className="mb-1 text-xs text-zinc-500">What most viewers see before &quot;…more&quot;</p>
                    <p className="whitespace-pre-line text-zinc-200">{aboveFold(description) || "—"}</p>
                  </div>
                  <label className="block text-sm">
                    <span className="flex justify-between text-zinc-400">
                      Hashtags (space-separated, most important first) <Counter n={hashtags.tags.length} max={15} />
                    </span>
                    <input className={`${input} mt-1`} value={tagText} onChange={(e) => setTagText(e.target.value)} />
                    <Issues issues={hashtags.issues} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={title} label="Copy title" />
                    <CopyButton text={youtubeCopy} label="Copy description + hashtags" />
                  </div>
                </div>
              </Card>

              <Card step="04" title="Release page">
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm text-zinc-400">Credits</p>
                    <Rows rows={credits} setRows={setCredits} a="Role" b="Name" max={12} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm text-zinc-400">Links (Instagram, Spotify, IMDb…)</p>
                    <Rows rows={links} setRows={setLinks} a="Label" b="https://…" max={6} />
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={createPage} className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-300">
                    Create release page
                  </button>
                  {releaseUrl && (
                    <>
                      <a href={releaseUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-amber-300 underline">
                        Open page ↗
                      </a>
                      <CopyButton text={releaseUrl} label="Copy link" />
                    </>
                  )}
                </div>
                {releaseError && <p className="mt-2 text-sm text-red-400">{releaseError}</p>}
                {description.length > RELEASE_DESCRIPTION_MAX && (
                  <p className="mt-2 text-xs text-zinc-500">The page shows the first {RELEASE_DESCRIPTION_MAX} characters of the description; the full text stays on YouTube.</p>
                )}
              </Card>

              <Card step="05" title="Announce on Telegram">
                <p className="mb-3 text-sm text-zinc-400">Posts the title, the opening lines, the video and the release page to the channel set on the server.</p>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="password"
                    className={`${input} max-w-xs`}
                    placeholder="Passcode"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={sendToTelegram}
                    disabled={announce.state === "sending" || !passcode}
                    className="rounded-lg border border-sky-400/50 px-5 py-2.5 text-sm font-semibold text-sky-300 hover:bg-sky-400/10 disabled:opacity-50"
                  >
                    {announce.state === "sending" ? "Posting…" : "Post to Telegram"}
                  </button>
                  {announce.msg && <p className={`text-sm ${announce.state === "error" ? "text-red-400" : "text-emerald-400"}`}>{announce.msg}</p>}
                </div>
              </Card>
            </>
          )}
        </div>

        <footer className="mt-12 text-xs text-zinc-600">Titles by Gemini. Limits and checks by YouTube&apos;s published rules, enforced in code.</footer>
      </div>
    </main>
  );
}
