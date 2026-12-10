import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ReleaseSchema, encodeRelease } from "@/lib/release";
import { aboveFold, watchUrl } from "@/lib/youtube";

const Input = z.object({ passcode: z.string().max(200), release: ReleaseSchema });

const fail = (status: number, error: string) => Response.json({ error }, { status });
const sha = (s: string) => createHash("sha256").update(s).digest();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function POST(req: Request) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId, ANNOUNCE_PASSCODE: passcode } = process.env;
  if (!token || !chatId || !passcode) return fail(503, "Telegram isn't set up on this server.");

  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid release data.");
  // The live demo is public, so only someone with the passcode may post to the channel.
  if (!timingSafeEqual(sha(parsed.data.passcode), sha(passcode))) return fail(401, "Wrong passcode.");

  const r = parsed.data.release;
  const pageUrl = `${new URL(req.url).origin}/release?d=${encodeRelease(r)}`;
  const text = [
    `<b>${esc(r.title)}</b>`,
    r.description && esc(aboveFold(r.description)),
    `▶️ <a href="${watchUrl(r.videoId)}">Watch on YouTube</a>\n🔗 <a href="${esc(pageUrl)}">Release page</a>`,
    r.hashtags.length ? esc(r.hashtags.slice(0, 5).join(" ")) : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { url: watchUrl(r.videoId), prefer_large_media: true },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { ok: boolean; description?: string };
    if (!data.ok) return fail(502, `Telegram refused the post: ${data.description ?? res.status}`);
    return Response.json({ ok: true, pageUrl });
  } catch {
    return fail(502, "Couldn't reach Telegram.");
  }
}
