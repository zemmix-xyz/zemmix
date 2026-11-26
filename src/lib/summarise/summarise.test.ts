import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAtom, parseHtml, parseRss, sniffKind, textOf, decodeEntities } from "./parse";
import { extract, sentences } from "./extract";
import { buildResult, cleanInput, perSourceCap } from "./service";
import { canonical, hashJson } from "./canonical";

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Chain Notes</title><link>https://ex.org</link>
<item><title>Mainnet upgrade scheduled</title><link>https://ex.org/a</link><pubDate>Wed, 25 Nov 2026 00:00:00 GMT</pubDate>
<description><![CDATA[<p>The network upgrade is scheduled for December 3 and node operators must update their clients before the upgrade.</p><p>Cookie settings apply to this site and you can subscribe to our newsletter.</p>]]></description></item>
<item><title>Grants round opens</title><link>https://ex.org/b</link><pubDate>Mon, 23 Nov 2026 00:00:00 GMT</pubDate>
<description>A new grants round opens for client teams preparing the upgrade, with applications closing on December 1.</description></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Release feed</title>
<entry><title>v2.1.0</title><link rel="alternate" href="/releases/v2.1.0"/><updated>2026-11-24T10:00:00Z</updated>
<content type="html">&lt;p&gt;This release adds support for the December network upgrade and fixes a client crash during sync.&lt;/p&gt;</content></entry></feed>`;
const HTML = `<html><head><title>Project blog</title><meta name="description" content="Updates from the project team about the upgrade and the client releases."><link rel="canonical" href="https://ex.org/blog"></head>
<body><nav><p>Home About Contact links that are long enough to count as a paragraph maybe</p></nav><article><h2>Upgrade timeline</h2>
<p>Client teams have tagged releases that support the network upgrade scheduled for December 3.</p><script>var x = "<p>not text</p>";</script></article></body></html>`;

test("entities and tags become plain text", () => {
  assert.equal(decodeEntities("a &amp; b &#39;c&#39; &#x2014;"), "a & b 'c' —");
  assert.equal(textOf("<p>One</p><p>Two &lt;b&gt;x&lt;/b&gt;</p>"), "One. Two x.");
  assert.equal(textOf("<script>alert(1)</script>Hi"), "Hi");
});

test("kind sniffing", () => {
  assert.equal(sniffKind(RSS), "rss");
  assert.equal(sniffKind(ATOM), "atom");
  assert.equal(sniffKind(HTML), "html");
});

test("RSS items keep title, absolute link, ISO date and text", () => {
  const d = parseRss(RSS, "https://ex.org/feed");
  assert.equal(d.title, "Chain Notes");
  assert.equal(d.items.length, 2);
  assert.equal(d.items[0].link, "https://ex.org/a");
  assert.equal(d.items[0].date, "2026-11-25T00:00:00.000Z");
  assert.match(d.items[0].text, /December 3/);
});

test("Atom links resolve against the feed URL and escaped HTML is read", () => {
  const d = parseAtom(ATOM, "https://code.example.com/org/repo/releases.atom");
  assert.equal(d.items[0].link, "https://code.example.com/releases/v2.1.0");
  assert.match(d.items[0].text, /December network upgrade/);
});

test("HTML reads article paragraphs and the description, never scripts", () => {
  const d = parseHtml(HTML, "https://ex.org/blog?x=1");
  assert.equal(d.items[0].link, "https://ex.org/blog");
  assert.ok(d.items.some((i) => /tagged releases/.test(i.text)));
  assert.ok(!d.items.some((i) => /not text/.test(i.text)));
  assert.ok(!d.items.some((i) => /Home About/.test(i.text)));
});

test("sentences drop boilerplate and short fragments", () => {
  const s = sentences("Short one. Cookie settings apply to this site and you can subscribe today. The upgrade is scheduled for December 3 and nodes must update.");
  assert.deepEqual(s, ["The upgrade is scheduled for December 3 and nodes must update."]);
});

test("extract is deterministic, keeps links and respects the caps", () => {
  const docs = [parseRss(RSS, "https://ex.org/feed"), parseAtom(ATOM, "https://code.example.com/x.atom"), parseHtml(HTML, "https://ex.org/blog")];
  const a = extract(docs, { points: 3, perSource: 1, focus: ["grants"] });
  const b = extract(docs, { points: 3, perSource: 1, focus: ["grants"] });
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a.map((p) => p.source)).size, 3);
  for (const p of a) assert.match(p.url, /^https:\/\//);
  const g = extract(docs, { points: 1, perSource: 1, focus: ["grants"] });
  assert.match(g[0].text, /grants/);
});

test("since drops older dated items", () => {
  const d = [parseRss(RSS, "https://ex.org/feed")];
  const p = extract(d, { points: 5, perSource: 5, focus: [], since: "2026-11-24" });
  assert.ok(p.every((x) => x.url === "https://ex.org/a"));
});

test("input rules", () => {
  const ok = cleanInput({ sources: ["https://ex.org/feed#x", "https://ex.org/feed", " "], points: 4, focus: "upgrade, grants" });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.input.sources, ["https://ex.org/feed"]);
    assert.deepEqual(ok.input.focus, ["upgrade", "grants"]);
  }
  const bad = cleanInput({ sources: ["http://ex.org", "ftp://x", "https://u:p@ex.org", "https://ex.org:8443/"], points: 20 });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.errors.length, 6);
  assert.equal(cleanInput({ sources: Array.from({ length: 6 }, (_, i) => `https://e${i}.org`) }).ok, false);
  assert.equal(perSourceCap(5, 1), 6);
  assert.equal(perSourceCap(5, 5), 2);
});

test("canonical JSON sorts keys and the hash is stable", () => {
  assert.equal(canonical({ b: 1, a: [true, null, "x"], c: undefined }), '{"a":[true,null,"x"],"b":1}');
  assert.equal(hashJson({ a: 1, b: 2 }), hashJson({ b: 2, a: 1 }));
  assert.throws(() => canonical({ a: NaN }));
});

test("result carries the input hash, the method and every point with a link", () => {
  const ci = cleanInput({ sources: ["https://ex.org/feed"], points: 3 });
  assert.ok(ci.ok);
  if (!ci.ok) return;
  const h = hashJson(ci.input);
  const r = buildResult(ci.input, h, [parseRss(RSS, "https://ex.org/feed")], [], new Date("2026-11-26T00:00:00Z"));
  assert.equal(r.inputHash, h);
  assert.match(r.method, /no language model/);
  assert.ok(r.points.length >= 1 && r.points.every((p) => p.url.startsWith("https://")));
});
