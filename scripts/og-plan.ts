/**
 * Decides which link-preview PNGs `deno task og` renders (#686, #611): the
 * cards the command line names, or else only the cards whose inputs changed
 * since the hashes recorded in `scripts/og-hashes.json`. Comparing inputs,
 * not PNG bytes, keeps an unchanged card untouched even when Chromium or the
 * system fonts render the same card a pixel differently.
 */

/** One card: its file under `static/img/og/` and the HTML it is rendered from. */
export interface OgCard {
  file: string
  html: string
}

/** File under `static/img/og/` → SHA-256 of the HTML it was rendered from. */
export type OgHashes = Record<string, string>

/** Hex SHA-256 of a card's HTML. */
export async function hashHtml(html: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(html),
  )
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

/** `blog/my-post.png` → `blog/my-post`; a slug, URL path or file path → the same shape. */
function normalize(arg: string): string {
  return arg.trim()
    .replace(/^\.\//, "")
    .replace(/^static\/img\/og\//, "")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.png$/, "")
}

function lastSegment(id: string): string {
  return id.slice(id.lastIndexOf("/") + 1)
}

/**
 * The cards the command-line arguments name. An argument is a card's file
 * (`blog/my-post.png`, with or without `static/img/og/` or `.png`) or, when no
 * file matches exactly, its last segment: a slug (`my-post`) or a page path
 * (`/blog/my-post`, `/work/foodrazor`). Throws on an argument that names no
 * card, so a typo never passes as "nothing to do".
 */
export function selectCards(cards: OgCard[], args: string[]): OgCard[] {
  const picked = new Set<OgCard>()
  for (const arg of args) {
    const wanted = normalize(arg)
    const exact = cards.filter((c) => normalize(c.file) === wanted)
    const matches = exact.length > 0
      ? exact
      : cards.filter((c) =>
        lastSegment(normalize(c.file)) === lastSegment(wanted)
      )
    if (wanted === "" || matches.length === 0) {
      throw new Error(
        `No OG card for "${arg}". Pass a post, project or tool slug, or a file under static/img/og/ such as blog/<slug>.png.`,
      )
    }
    for (const card of matches) picked.add(card)
  }
  return cards.filter((c) => picked.has(c))
}

/**
 * The cards a run without arguments renders: those whose HTML hash differs
 * from the recorded one, and those whose PNG is missing.
 */
export function changedCards(
  cards: OgCard[],
  hashes: OgHashes,
  recorded: OgHashes,
  exists: (file: string) => boolean,
): OgCard[] {
  return cards.filter((c) =>
    recorded[c.file] !== hashes[c.file] || !exists(c.file)
  )
}

/**
 * The hashes to record after a run: the rendered cards' new hashes on top of
 * the recorded ones. A run over every card also drops entries for cards that
 * no longer exist; a run over named cards leaves the others as they were.
 */
export function nextHashes(
  recorded: OgHashes,
  hashes: OgHashes,
  rendered: OgCard[],
  allCards: boolean,
): OgHashes {
  const next: OgHashes = {}
  for (const [file, hash] of Object.entries(recorded)) {
    if (!allCards || file in hashes) next[file] = hash
  }
  for (const card of rendered) next[card.file] = hashes[card.file]
  return Object.fromEntries(
    Object.entries(next).sort(([a], [b]) => a.localeCompare(b)),
  )
}

/**
 * What `deno task og [name...]` renders and records: with arguments, the
 * named cards, keeping every other recorded hash; without, the changed or
 * missing cards, dropping hashes of cards that no longer exist.
 */
export function planRun(
  cards: OgCard[],
  hashes: OgHashes,
  recorded: OgHashes,
  args: string[],
  exists: (file: string) => boolean,
): { todo: OgCard[]; next: OgHashes } {
  const todo = args.length > 0
    ? selectCards(cards, args)
    : changedCards(cards, hashes, recorded, exists)
  return { todo, next: nextHashes(recorded, hashes, todo, args.length === 0) }
}

/**
 * A card's subtitle: the description's first sentence, or its first paragraph
 * when that sentence is too long, capped at `maxChars` (#581). A sentence ends
 * only at a `.`, `!` or `?` followed by a space or the end, so a name such as
 * "Tasks.org" stays whole, and never at "e.g." or "i.e.". A closing quote right
 * after the mark stays with its sentence. A capped subtitle is cut at the last
 * word boundary before the cap and ends in an ellipsis, never mid-word.
 */
export function ogSubtitle(text: string, maxChars = 160): string {
  const firstParagraph = text.split(/\n\n+/)[0].replace(/\s+/g, " ").trim()
  const firstSentence = firstParagraph.match(
    /^.*?(?<!\b(?:e\.g|i\.e))[.!?]["”’]*(?=\s|$)/,
  )?.[0] ?? firstParagraph
  const source = firstSentence.length <= maxChars
    ? firstSentence
    : firstParagraph
  if (source.length <= maxChars) return source
  const head = source.slice(0, maxChars - 1)
  const space = source.slice(0, maxChars).lastIndexOf(" ")
  const cut = space > 0 ? head.slice(0, space) : head
  return `${cut.replace(/[\s,;:–—-]+$/, "")}…`
}
