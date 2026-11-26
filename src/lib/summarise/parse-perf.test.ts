import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDoc, textOf } from "./parse";

const MB = 1_500_000;
const fill = (unit: string) => unit.repeat(Math.ceil(MB / unit.length)).slice(0, MB);

const HOSTILE: [string, string][] = [
  ["unclosed <p>", `<html><body><article>${fill("<p>some words ")}`],
  ["unclosed <item>", `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${fill("<item><title>t")}`],
  ["unclosed <entry>", `<feed xmlns="http://www.w3.org/2005/Atom">${fill("<entry><link href='/a'>")}`],
  ["unclosed <script>", `<html><body>${fill("<script>var a=1;")}`],
  ["< without >", `<html><body><main>${fill("<p<p<p a")}`],
  ["unclosed comments", `<html><body>${fill("<!-- x ")}`],
  ["unclosed CDATA", `<rss><channel>${fill("<item><description><![CDATA[ x ")}`],
  ["many <link and <meta", `<html><head>${fill("<link rel=canonical href='/x' <meta name=description ")}`],
  ["entity runs", `<html><body><p>${fill("&aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")}</p>`],
];

for (const [name, body] of HOSTILE) {
  test(`hostile document parses in linear time: ${name}`, () => {
    const t = performance.now();
    const d = parseDoc(body, "https://ex.org/");
    const ms = performance.now() - t;
    assert.ok(ms < 200, `${name}: ${ms.toFixed(1)} ms`);
    assert.ok(d.items.length <= 200);
  });
}

test("textOf on 1.5 MB of hostile markup stays fast", () => {
  const t = performance.now();
  textOf(fill("<a <b <c &#x1 <!-- <![CDATA[ "));
  assert.ok(performance.now() - t < 200);
});
