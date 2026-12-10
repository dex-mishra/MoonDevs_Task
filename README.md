# Release Kit

Paste a song or short film. Get YouTube titles, a description and hashtags, turn the best into a release page, and announce it on Telegram, all in one flow.

I built it around my own horror short, [THE BULB](https://youtu.be/ERYIM3v-b-s).

**Live:** https://dex-release-kit.vercel.app · **Demo video:** _link here_

## What it does

1. **Idea machine.** You give a topic (and optionally the YouTube link). Gemini writes five titles, each from a different angle (curiosity, emotion, search, bold, story), with one line on why it works, plus a description and hashtags.
2. **YouTube's rules, checked in code.** The app does not trust the AI to respect limits. It checks them itself: titles over 100 characters, `<` and `>` (YouTube rejects both), more than 60 hashtags (YouTube then ignores all of them), duplicates and spaces in hashtags. It shows a phone-search preview, which three hashtags will appear above the title, and the two lines viewers see before "…more".
3. **Release page.** Add credits and links, click once, get a shareable page with the cover, the player, credits and links. The whole page is stored in its URL, so there is no database, and link previews (WhatsApp, X, Telegram) show the thumbnail.
4. **Telegram announce.** One button posts the title, the opening lines, the video and the release page to a channel. It needs a passcode, so visitors to the public demo can't post.

## Run it

```bash
npm install
cp .env.example .env.local   # add a free GEMINI_API_KEY (Telegram is optional)
npm run dev                  # http://localhost:3000
npm test                     # unit tests for the YouTube checks and release links
```

Deploy: import the repo on Vercel and add the same variables.

## How I built it

- **Next.js 16 (App Router) + TypeScript + Tailwind**, deployed on Vercel.
- **Gemini (`gemini-3.5-flash`, free tier) via Google's `@google/genai` SDK** with JSON output shaped by a Zod schema. The schema only guides the model, so the server validates every answer against it before the UI sees it. Blocked and unreadable answers get their own error messages.
- **Design:** neon-yellow liquid drifting on black behind dark frosted glass, with The Moon Devs' logo and their purple neon for highlights (the liquid's rim glow, the selected title, focus rings). Yellow means "do this": every main button is yellow. The liquid is a small WebGL2 shader drawn at reduced resolution. It slows down or freezes on weak machines, pauses in background tabs, respects reduced motion, and falls back to plain CSS without WebGL.
- **YouTube oEmbed** reads the video's current title and channel, no API key needed.
- **Hard limits live in `lib/youtube.ts`**, apart from the AI, and are unit-tested (`node --test`).
- Release data is validated again when the page is opened, because anyone can edit a URL (only `http(s)` links are allowed, so a `javascript:` link can't be smuggled in).
- Basic abuse protection: input size limits, a per-IP rate limit on the AI route, and a passcode (compared in constant time) on the Telegram route.

**Tools:** Claude Code for most of the code, which I reviewed, tested in the browser and adjusted.

## Shortcuts I took on purpose

- The rate limit is in memory, so it resets when a serverless instance restarts. Fine for a demo; Redis for real traffic.
- Release pages live in the URL, so links are long and there are no pretty slugs or view counts. A small database would fix both.
- The release page shows the first 600 characters of the description to keep links short.
- The phone preview and the "…more" cut are approximations; YouTube changes them by device.

## What I'd add next

- **Release bot:** watch a channel's RSS feed and run this flow automatically on every new upload (Discord too).
- **A/B titles:** YouTube now tests titles natively; export the top three straight into it.
- **Thumbnail check:** flag text too small to read at phone size.
- Saved projects and short links (needs a database and sign-in).
