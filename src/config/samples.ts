/*
 * Sample inputs for the project-news summariser: public feeds and pages that answered from this build machine on 26 Nov 2026
 * (RSS 200, Atom 200, HTML 200). They are examples of what a customer can paste, not partners or endorsements.
 */
export const SAMPLE_SOURCES = [
  { id: "eth-blog", label: "Protocol blog feed", kind: "RSS", url: "https://blog.ethereum.org/en/feed.xml", note: "A foundation blog, newest posts first." },
  { id: "viem", label: "Library release notes", kind: "Atom", url: "https://github.com/wevm/viem/releases.atom", note: "Release notes of an open-source TypeScript library." },
  { id: "foundry", label: "Toolchain releases", kind: "Atom", url: "https://github.com/foundry-rs/foundry/releases.atom", note: "Release notes of the Solidity toolchain this project tests with." },
  { id: "forum", label: "Research forum", kind: "RSS", url: "https://ethereum-magicians.org/latest.rss", note: "Latest topics of an open research forum." },
] as const;

/** Price used by the practice desk and the example listing (play money until a listing exists on chain). */
export const PRACTICE_PRICE_USDG = "0.50";
