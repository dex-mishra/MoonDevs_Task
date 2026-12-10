import { ApiError, FinishReason, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { checkHashtags, parseVideoId } from "@/lib/youtube";

export const maxDuration = 60;

const Input = z.object({
  kind: z.enum(["song", "film"]),
  topic: z.string().trim().min(3, "Tell it what the song or film is about.").max(1500),
  videoUrl: z.string().trim().max(300).optional(),
});

const ANGLES = ["curiosity", "emotion", "search", "bold", "story"] as const;

const Kit = z.object({
  titles: z.array(z.object({ angle: z.enum(ANGLES), title: z.string(), why: z.string() })),
  description: z.string(),
  hashtags: z.array(z.string()),
});

const SYSTEM = `You write YouTube packaging (titles, description, hashtags) for independent musicians and filmmakers.

Titles: write exactly five, one per angle: curiosity, emotion, search, bold, story. Each must be under 100 characters, with the words that matter in the first 60, because phones cut the rest. Promise only what the video delivers. At most one word in capitals. Never use < or >. "why" is one plain sentence on who the title hooks and why it works.

Description: the first two lines must stand alone, because they are all most viewers see before "...more". Then two or three short paragraphs. Use only facts the creator gave: never invent cast, awards, dates, streaming platforms or quotes. No hashtags inside the description.

Hashtags: 5 to 10, most important first (YouTube shows the first three above the title), no spaces, a mix of broad and specific.`;

// shortcut: per-instance memory, so the limit resets on cold starts; use a shared store (e.g. Redis) if this gets real traffic.
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}

async function videoInfo(id: string): Promise<{ title: string; author: string } | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    return { title: data.title ?? "", author: data.author_name ?? "" };
  } catch {
    return null;
  }
}

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail(503, "The server has no GEMINI_API_KEY set.");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (rateLimited(ip)) return fail(429, "Too many requests. Try again in a few minutes.");

  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Invalid input.");
  const { kind, topic, videoUrl } = parsed.data;

  let video: { id: string; title: string; author: string } | null = null;
  if (videoUrl) {
    const id = parseVideoId(videoUrl);
    if (!id) return fail(400, "That doesn't look like a YouTube link.");
    const info = await videoInfo(id);
    if (!info) return fail(400, "Couldn't find that video. Is it public or unlisted?");
    video = { id, ...info };
  }

  const prompt = [
    `Kind: ${kind === "song" ? "a song / music video" : "a short film"}`,
    video && `Current YouTube title: ${video.title}\nChannel: ${video.author}`,
    `What the creator says it is about:\n${topic}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        systemInstruction: SYSTEM,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(Kit),
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });
    const finish = res.candidates?.[0]?.finishReason;
    if (res.promptFeedback?.blockReason || finish === FinishReason.SAFETY || finish === FinishReason.PROHIBITED_CONTENT)
      return fail(422, "The model declined this request. Try rewording the topic.");
    // The schema guides the model but is not a guarantee, so the answer is validated here.
    let kit: z.infer<typeof Kit> | null = null;
    try {
      kit = Kit.parse(JSON.parse(res.text ?? ""));
    } catch {}
    if (!kit || kit.titles.length === 0) return fail(502, "The model returned an unreadable answer. Try again.");

    return Response.json({
      video,
      kit: {
        titles: kit.titles.map((t) => ({ ...t, title: t.title.replace(/[<>]/g, "").trim() })),
        description: kit.description.replace(/[<>]/g, "").trim(),
        hashtags: checkHashtags(kit.hashtags).tags.slice(0, 15),
      },
    });
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401 || err.status === 403) return fail(503, "The server's API key was rejected.");
      if (err.status === 429) return fail(429, "The free AI quota is used up for now. Try again in a minute.");
      return fail(502, `The AI service returned an error (${err.status}).`);
    }
    console.error(err);
    return fail(500, "Something went wrong while generating.");
  }
}
