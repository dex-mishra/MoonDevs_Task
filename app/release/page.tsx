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
    <main className="relative min-h-screen overflow-hidden bg-black text-zinc-100">
      <img
        src={thumbnail(r.videoId)}
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-3xl"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/70 to-black" />

      <div className="relative mx-auto max-w-3xl px-5 py-14 sm:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-300">
          {r.kind === "film" ? "Short film · Out now" : "New release · Out now"}
        </p>
        <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-5xl">{r.title}</h1>

        <div className="mt-8 aspect-video overflow-hidden rounded-xl border border-white/10 shadow-2xl shadow-amber-500/10">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${r.videoId}`}
            title={r.title}
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={watchUrl(r.videoId)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-300"
          >
            Watch on YouTube
          </a>
          {r.links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-medium hover:bg-white/10"
            >
              {l.label}
            </a>
          ))}
        </div>

        {r.description && <p className="mt-10 whitespace-pre-line leading-relaxed text-zinc-300">{r.description}</p>}

        {r.credits.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-[0.3em] text-zinc-500">Credits</h2>
            <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
              {r.credits.map((c, i) => (
                <div key={i} className="flex justify-between gap-4 border-b border-white/10 pb-2">
                  <dt className="text-zinc-400">{c.role}</dt>
                  <dd className="text-right font-medium">{c.name}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {r.hashtags.length > 0 && <p className="mt-10 text-sm text-amber-200/70">{r.hashtags.join(" ")}</p>}

        <footer className="mt-16 text-xs text-zinc-600">
          Made with <Link href="/" className="underline hover:text-zinc-400">Release Kit</Link>
        </footer>
      </div>
    </main>
  );
}
