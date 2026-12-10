import { z } from "zod";

// A release page lives entirely in its URL, so it needs no database.
// shortcut: long descriptions are cut to 600 characters to keep links short; move to a database for full text.
export const RELEASE_DESCRIPTION_MAX = 600;

const webUrl = z.url({ protocol: /^https?$/ }).max(500);

export const ReleaseSchema = z.object({
  videoId: z.string().regex(/^[\w-]{11}$/),
  kind: z.enum(["song", "film"]),
  title: z.string().trim().min(1).max(100),
  description: z.string().max(RELEASE_DESCRIPTION_MAX),
  hashtags: z.array(z.string().max(60)).max(15),
  credits: z.array(z.object({ role: z.string().trim().min(1).max(40), name: z.string().trim().min(1).max(80) })).max(12),
  links: z.array(z.object({ label: z.string().trim().min(1).max(30), url: webUrl })).max(6),
});

export type Release = z.infer<typeof ReleaseSchema>;

function toBase64Url(text: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeRelease(release: Release): string {
  return toBase64Url(JSON.stringify(ReleaseSchema.parse(release)));
}

/** Anyone can edit a URL, so everything decoded is validated again. */
export function decodeRelease(data: string | undefined | null): Release | null {
  if (!data || data.length > 8000) return null;
  try {
    const parsed = ReleaseSchema.safeParse(JSON.parse(fromBase64Url(data)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
