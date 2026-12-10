import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVideoId, checkTitle, checkHashtags, checkDescription, aboveFold } from "./youtube.ts";
import { encodeRelease, decodeRelease, groupCredits, type Release } from "./release.ts";

test("groupCredits merges one person's roles, keeps order", () => {
  assert.deepEqual(
    groupCredits([
      { role: "Director", name: "Devansh Mishra" },
      { role: "Writer", name: "devansh mishra " },
      { role: "director", name: "Devansh Mishra" },
      { role: "Cast", name: "Devansh Mishra & Shivansh, Aarav" },
    ]),
    [
      { name: "Devansh Mishra", roles: ["Director", "Writer", "Cast"] },
      { name: "Shivansh", roles: ["Cast"] },
      { name: "Aarav", roles: ["Cast"] },
    ],
  );
});

test("parseVideoId handles every common link shape", () => {
  const id = "ERYIM3v-b-s";
  for (const s of [
    "https://youtu.be/ERYIM3v-b-s?si=YcYTY1y6u6b1dpig",
    "https://www.youtube.com/watch?v=ERYIM3v-b-s&t=10",
    "youtube.com/shorts/ERYIM3v-b-s",
    "https://m.youtube.com/embed/ERYIM3v-b-s",
    id,
  ])
    assert.equal(parseVideoId(s), id, s);
  assert.equal(parseVideoId("https://vimeo.com/123"), null);
  assert.equal(parseVideoId("not a link"), null);
});

test("titles: length and forbidden characters", () => {
  assert.deepEqual(checkTitle("The Bulb"), []);
  assert.equal(checkTitle("x".repeat(101))[0].level, "error");
  assert.equal(checkTitle("x".repeat(80))[0].level, "warn");
  assert.ok(checkTitle("a <b>").some((i) => i.level === "error"));
  assert.ok(checkDescription("x".repeat(5001)).some((i) => i.level === "error"));
});

test("hashtags are normalised, de-duplicated and capped", () => {
  const { tags, issues } = checkHashtags("#Horror horror, Short Film #फ़िल्म ##");
  assert.deepEqual(tags, ["#Horror", "#Short", "#Film", "#फ़िल्म"]);
  assert.deepEqual(issues, []);
  const many = checkHashtags(Array.from({ length: 61 }, (_, i) => `t${i}`));
  assert.equal(many.issues[0].level, "error");
});

test("aboveFold keeps the first two lines, cut at the fold", () => {
  assert.equal(aboveFold("one\ntwo\nthree"), "one\ntwo");
  assert.ok(aboveFold("y".repeat(300)).length <= 151);
});

const release: Release = {
  videoId: "ERYIM3v-b-s",
  kind: "film",
  title: "THE BULB — a horror short ✨",
  description: "Line one\nलाइन दो",
  hashtags: ["#horror"],
  credits: [{ role: "Director", name: "Devansh Mishra" }],
  links: [{ label: "Instagram", url: "https://instagram.com/x" }],
};

test("release round-trips through the URL, unicode included", () => {
  assert.deepEqual(decodeRelease(encodeRelease(release)), release);
});

test("tampered or unsafe release data is rejected", () => {
  assert.equal(decodeRelease("garbage!!"), null);
  assert.equal(decodeRelease(undefined), null);
  const bad = { ...release, links: [{ label: "x", url: "javascript:alert(1)" }] };
  const raw = Buffer.from(JSON.stringify(bad)).toString("base64url");
  assert.equal(decodeRelease(raw), null);
  assert.throws(() => encodeRelease(bad));
});
