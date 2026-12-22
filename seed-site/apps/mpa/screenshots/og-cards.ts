/** The Open Graph card of one website page: its words (marketing brief 4.3) and picture. */
export interface OgCard {
  file: string
  eyebrow: string
  title: string
  sub: string
  /** A dark picture under `static/`, such as `shots/notes-dark-1280.webp`, or "" for words only. */
  shot: string
  /** How far down the screenshot its frame starts, in the card's pixels. */
  top?: number
  /** How wide the screenshot is drawn, in the card's pixels: 860 unless set. */
  width?: number
}

/** The cards `capture.ts` renders into `static/og/`, one per page that has its own. */
export const OG_CARDS: OgCard[] = [
  {
    file: "home",
    eyebrow: "The free SaaS starter",
    title: "Everything your app needs before its first feature",
    sub: "Seed · sign-up, payments, groups and an admin panel that already work",
    shot: "shots/notes-dark-1280.webp",
  },
  {
    file: "subscribe",
    eyebrow: "Newsletter",
    title: "What shipped in Seed, briefly.",
    sub: "A short email when Seed has news",
    shot: "",
  },
]
