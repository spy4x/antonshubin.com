/**
 * The words and pictures `/tools/seed` prints besides its `TOOLS` entry. The demo's guest access and
 * nightly reset are described in spy4x/seed's docs/demo.md.
 */

/** The demo's SPA, where a visitor can start as a guest. */
export const SEED_DEMO_APP = `https://app.seedsaas.com`

export const SEED_WORDS = {
  quickStart: `Start a product from it`,
  createCommand: `gh repo create my-product --template spy4x/seed --private --clone`,
  copy: `Copy`,
  copyCreate: `Copy the quick-start command`,
  website: `Website:`,
  next: `The next commands`,
  /** The README's commands, split after `init`: it asks for the project name. */
  setupCommands: `cd my-product\ndeno task init`,
  copySetup: `Copy the set-up commands`,
  /** Between the code words: `init`, the env file, then the rest. */
  init: `init`,
  afterInit: `generates the secrets in`,
  envFile: `infra/envs/.env`,
  answer: `and asks for the project name. Answer it, then run:`,
  devCommand: `deno task dev`,
  copyDev: `Copy the start command`,
  thenOpen: `Then open`,
  localUrl: `http://app.localhost`,
  docs: { label: `The full quick start`, href: `https://github.com/spy4x/seed#quick-start` },
  running: `See it running`,
  demoNote:
    `Try the sample data as a guest. The public admin panel shows other visitors your IP address and any email address you sign up with. The demo resets every night at midnight Pacific time.`,
} as const

/** The live surfaces of "See it running": a card each, one link to the real thing. */
export const SEED_SURFACES: readonly {
  id: string
  href: string
  /** The `outbound` event's `to`. */
  to: string
  title: string
  line?: string
  linkLabel: string
  /** The shot's file stem under `/img/tools/seed/`, at 360 and 720px wide. */
  shot: string
  alt: string
}[] = [
  {
    id: `app`,
    href: SEED_DEMO_APP,
    to: `demo-app`,
    title: `The app`,
    line: `The SPA, which works offline.`,
    linkLabel: `Open the app`,
    shot: `running-app`,
    alt:
      `Seed's demo app in the dark theme: the Notes page of the group Product team, with tag filters and notes such as Release notes for 2.4.`,
  },
  {
    id: `site`,
    href: `https://seedsaas.com`,
    to: `website`,
    title: `The public website`,
    linkLabel: `Open seedsaas.com`,
    shot: `running-site`,
    alt:
      `The seedsaas.com home page: the headline The groundwork of your SaaS, already built, with Try the live demo and View on GitHub buttons.`,
  },
]

/** Seed's admin panel video, which replaces a link to the admin panel. */
export const SEED_ADMIN_VIDEO = {
  title: `Seed's admin panel`,
  caption:
    `What an operator sees: the last 30 days at a glance, anyone found by name with their sessions and history, actions that ask first, who pays and every refund, the newsletter, the blog, background jobs, and the health of every service. Sample data, 54\u00a0s, with captions and music.`,
  sources: [
    { src: `/video/tools/seed/admin-panel.webm`, type: `video/webm` },
    { src: `/video/tools/seed/admin-panel.mp4`, type: `video/mp4` },
  ],
  poster: {
    src: `/video/tools/seed/admin-panel-poster-1920.webp`,
    width: 1920,
    height: 1200,
  },
}

/** The "try it" link of a "What you get" card, by the feature's title. Billing has none. */
export const SEED_TRY_LINKS: Readonly<Record<string, string>> = {
  "Teams from the first sign-up": `Try it in the demo`,
  "Realtime by default": `Try it: open the demo in two windows`,
  "Works offline": `Try it: open the demo, then go offline`,
  "Sign-in done properly": `Open the sign-in screen`,
}
