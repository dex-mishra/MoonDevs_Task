/* eslint-disable @next/next/no-img-element -- YouTube thumbnails, no image optimisation needed */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { decodeRelease } from "@/lib/release";
import { aboveFold, thumbnail, watchUrl } from "@/lib/youtube";

// The whole page comes from the URL and renders without any fetch, so blocking on it is fine.
export const instant = false;

type Props = { searchParams: Promise<{ d?: string | string[] }> };

async function load(searchParams: Props["searchParams"]) {
  const { d } = await searchParams;
  return decodeRelease(Array.isArray(d) ? d[0] : d);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const r = await load(searchParams);
  if (!r) return { title: "Release not found" };
  const description = aboveFold(r.description);
  return {
    title: r.title,
    description,
    openGraph: { title: r.title, description, images: [thumbnail(r.videoId)], type: "video.other" },
    twitter: { card: "summary_large_image", title: r.title, description, images: [thumbnail(r.videoId)] },
  };
}

export default async function ReleasePage({ searchParams }: Props) {
  const r = await load(searchParams);
  if (!r) notFound();


  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 sm:py-6">
      <nav className="flex">
        <Link href="/" className="flex items-center gap-2.5 bg-surface rounded-2xl border border-border px-3 py-2 text-sm shadow-card hover:border-accent/60">
          <img src="/brand/logo.png" alt="" className="h-6 w-6 invert" />
          <span className="font-semibold">Release Kit</span>
        </Link>
      </nav>

      <header className="mt-12 sm:mt-16">
        <p className="on-liquid text-sm font-bold uppercase tracking-[0.25em]">{r.kind === "film" ? "Short film · Out now" : "New release · Out now"}</p>
        <h1 className="on-liquid mt-3 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{r.title}</h1>
      </header>

      <section className="bg-surface mt-8 rounded-card border border-border p-3 shadow-card sm:p-4">
        <div className="aspect-video overflow-hidden rounded-xl bg-black">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${r.videoId}`}
            title={r.title}
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
        <div className="flex flex-wrap gap-2 px-1 pb-1 pt-4">
          <a
            href={watchUrl(r.videoId)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 font-semibold text-black shadow-glow-yellow hover:bg-brand-600"
          >
            Watch on YouTube <span aria-hidden>→</span>
          </a>
          {r.links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-border bg-white/5 px-4 py-2.5 font-medium hover:border-accent/60 hover:bg-white/10"
            >
              {l.label}
            </a>
          ))}
        </div>
      </section>

      {(r.description || r.credits.length > 0 || r.hashtags.length > 0) && (
        <section className="bg-surface mt-5 space-y-8 rounded-card border border-border p-5 shadow-card sm:p-7">
          {r.description && <p className="whitespace-pre-line leading-relaxed">{r.description}</p>}

          {r.credits.length > 0 && (
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted">Credits</h2>
              <dl className="mt-3 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                {r.credits.map((c, i) => (
                  <div key={i} className="flex justify-between gap-4 border-b border-border py-2.5">
                    <dt className="text-muted">{c.role}</dt>
                    <dd className="text-right font-semibold">{c.name}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {r.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {r.hashtags.map((h) => (
                <span key={h} className="rounded-full bg-accent/15 px-2.5 py-0.5 text-sm font-medium text-[#d9b3ff]">
                  {h}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <footer className="mt-10 pb-4 text-sm">
        <Link href="/" className="bg-surface inline-block rounded-full border border-border px-3 py-1 text-muted hover:text-ink">
          Made with Release Kit
        </Link>
      </footer>
    </main>
  );
}
