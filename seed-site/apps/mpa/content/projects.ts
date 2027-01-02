/** A client project: its record feeds `/work` and, later, every case page. */
export interface Project {
  title: string
  slug: string
  externalURL?: string
  externalURLDead?: boolean
  description: string
  logoImageURL?: string
  /** The logo was drawn for a light background and nearly disappears on a dark card: show it on a light plate. */
  logoPlate?: boolean
  /** The logo was drawn for a dark background and nearly disappears in the light theme: show it on a dark plate there. */
  logoOnDark?: boolean
  logoText?: string
  role?: string
  tags?: string[]
  screenshotURLs?: string[]
  /** Pixel size shared by every file in `screenshotURLs`; unset when the files differ in size. */
  screenshotSize?: { width: number; height: number }
  /** Pixel sizes by file name, for the files `heroSize` and `screenshotSize` do not cover. */
  screenshotSizes?: Record<string, { width: number; height: number }>
  /** The picture on the project's `/work` highlight card: a WebP about 720px wide, with its pixel size. */
  cardImage?: { src: string; width: number; height: number }
  videoURL?: string
  madeForName?: string
  madeForURL?: string
  archived?: boolean
  outcome?: string
  /** What the product is, in a few words from its description, starting in lower case. */
  kind?: string
  /** Another name the product goes by. */
  alternateName?: string
  /** Pixel size of the first screenshot's served file, for a project whose files differ in size. */
  heroSize?: { width: number; height: number }
  /** Other widths of the first screenshot, as an `<img srcset>`, so a phone fetches the smaller file. */
  heroSrcset?: string
  /** Margin note id that sources `outcome`. */
  outcomeNote?: string
  /** Margin note id that sources the live `externalURL`. */
  externalURLNote?: string
  /** The live link's text when the link is not the product itself, such as a published report. */
  externalURLLabel?: string
  /** The catalog item closest to this work today. */
  catalogSlug?: string
  /** When the work happened, in whole years. */
  period?: Period
  /** Something the client company achieved later, without Anton. */
  companyOutcome?: { text: string; href: string }
}

/** Years a project ran: `to` omitted means one year, `ongoing` means still running. */
export interface Period {
  from: number
  to?: number
  ongoing?: boolean
}

/** `2021`, `2018–2019` or `2024–now`, with an en dash. */
export function formatPeriod(period: Period): string {
  if (period.ongoing) return `${period.from}–now`
  if (period.to && period.to !== period.from) {
    return `${period.from}–${period.to}`
  }
  return `${period.from}`
}

/** Every client project, in the order the old website listed them. */
export const PROJECTS: readonly Project[] = [
  {
    title: `SmartLite`,
    slug: `smartlite`,
    kind: `real-time IoT control for about 200 lamp poles`,
    heroSize: { width: 1440, height: 1000 },
    heroSrcset:
      `/img/projects/smartlite/01-dashboard-with-invented-poles-800.webp 800w, /img/projects/smartlite/01-dashboard-with-invented-poles.webp 1440w`,
    cardImage: { src: `/img/projects/smartlite/card.webp`, width: 720, height: 450 },
    catalogSlug: `zero-to-production-saas-mvp`,
    role: `Full-stack (web app + backend + infrastructure)`,
    logoImageURL: `/img/projects/smartlite/logo.svg`,
    description:
      `Real-time IoT control platform running in production at Gardens by the Bay, Singapore — about 200 lamp poles managed across the public-facing park, live since 2024 and still under my maintenance. Yumetronics handled the hardware and on-site pole integrations; I built the software side end-to-end: the operator web app, the backend services, the AWS infrastructure, and the deploy pipeline. Three months from kickoff to production, no prior code.\n\nThe platform bridges MQTT-driven hardware control with an operator-friendly web dashboard. Pole state, sensor readings, and command acknowledgements flow over MQTT for low-latency control; database changes propagate to connected clients via PostgreSQL LISTEN/NOTIFY for a live multi-user dashboard without polling. Operators see a geographic map of every pole, scheduled automation (time-of-day, sensor-triggered, manual override), motion and ambient-light triggers, failure detection with automatic alerts through PWA push, Telegram, and WhatsApp — plus CSV and Excel exports, charts for incident reporting, role-based access (admin / supervisor / operator / viewer), TOTP 2FA, and a mobile PWA so on-site staff can act from the field.\n\nThe screenshots on this page cover every operator page.`,
    tags: [
      `IoT`,
      `Real-time`,
      `Dashboard`,
      `MQTT`,
      `WebSockets`,
      `Leaflet`,
      `AWS`,
      `Deno`,
      `TypeScript`,
      `PostgreSQL`,
      `Docker`,
      `PWA`,
    ],
    screenshotURLs: [
      `01-dashboard-with-invented-poles.webp`,
      `02-lampboxes.webp`,
      `03-alerts.webp`,
      `04-schedules.webp`,
      `05-zones.webp`,
      `06-users.webp`,
      `07-gateways.webp`,
      `08-sensors.webp`,
      `09-regions.webp`,
      `10-lamp-profiles.webp`,
      `11-admin-settings.webp`,
      `12-profile.webp`,
    ],
    screenshotSize: { width: 1440, height: 1000 },
    period: { from: 2024, ongoing: true },
    madeForName: `Yumetronics`,
    madeForURL: `https://yumetronics.com.sg/`,
    outcome: `Built solo in 3 months; about 200 lamp poles in production since 2024.`,
  },
  {
    title: `Truth or Dare (DareChat)`,
    slug: `truth-or-dare`,
    kind: `real-time multiplayer game`,
    alternateName: `Truth or Dare`,
    heroSize: { width: 1600, height: 2021 },
    heroSrcset:
      `/img/projects/truth-or-dare/01-home-800.webp 800w, /img/projects/truth-or-dare/01-home.webp 1600w`,
    cardImage: { src: `/img/projects/truth-or-dare/card.webp`, width: 720, height: 450 },
    catalogSlug: `cto-advisory-retainer`,
    externalURL: `https://darechat.me`,
    role: `Tech Lead & Architect`,
    description:
      `I designed the backend for DareChat, a real-time multiplayer game for Russian speakers. I gave the apps and the admin tools separate APIs. Players could chat even when they connected to different servers. The game checked uploaded pictures automatically.\n\nBuilt for founder Rustam Zaripov in 2022, the game is live at darechat.me. The marketing site (SvelteKit) and an Angular web app consume the same public REST API that mobile clients do. The iOS and Android apps live in the founder's separate repos.\n\nThe backend runs in one Nx monorepo with two NestJS APIs on Express (public REST + admin) using CQRS handlers. It uses JWT-bearer auth across both APIs and custom Nx libraries for shared command/query handlers. The public API is Swagger-documented at darechat.me/api.\n\nSocket.IO chat scaled across nodes via the Redis pub/sub adapter. The game uses Google Cloud Vision for user-uploaded image moderation. The backend also uses Firebase auth + storage + FCM push notifications, Prisma on PostgreSQL and MinIO-compatible media storage.`,
    tags: [
      `Nest.js`,
      `Express.js`,
      `Nx monorepo`,
      `CQRS`,
      `Microservices`,
      `PostgreSQL`,
      `Prisma`,
      `Redis`,
      `Socket.IO`,
      `WebSockets`,
      `Swagger`,
      `JWT`,
      `TypeScript`,
      `Firebase`,
      `FCM`,
      `Google Cloud Vision`,
      `Docker`,
    ],
    logoImageURL: `/img/projects/truth-or-dare/logo.svg`,
    screenshotURLs: [
      `01-home.webp`,
      `03-swagger-overview.webp`,
      `04-game-modes.webp`,
      `05-truth-or-dare.webp`,
      `06-players-list.webp`,
    ],
    screenshotSizes: {
      "03-swagger-overview.webp": { width: 1280, height: 800 },
      "04-game-modes.webp": { width: 600, height: 1299 },
      "05-truth-or-dare.webp": { width: 600, height: 1299 },
      "06-players-list.webp": { width: 600, height: 1299 },
    },
    period: { from: 2022 },
    madeForName: `Rustam Zaripov`,
    madeForURL: `https://www.linkedin.com/in/rustam-zaripov-69436559/`,
    outcome:
      `~40K monthly active users — live at darechat.me with a Swagger-documented public REST API at darechat.me/api.`,
  },
  {
    title: `FoodRazor`,
    slug: `foodrazor`,
    kind: `invoices, orders to suppliers and price tracking`,
    heroSize: { width: 1600, height: 801 },
    cardImage: { src: `/img/projects/foodrazor/card.webp`, width: 720, height: 450 },
    catalogSlug: `cto-advisory-retainer`,
    externalURL: `https://foodrazor.com`,
    description:
      `FoodRazor lets restaurants digitize paper invoices, automating orders to suppliers and tracking price fluctuations. I joined a team that had no developers and hired its developers from my own pool of senior developers. The client, Michael Distel, and I became close friends.`,
    role: `Tech Lead`,
    tags: [`Angular`, `Node.js`, `Express.js`, `GCP`, `Firebase`, `Firestore`],
    logoImageURL: `/img/projects/foodrazor/logo.svg`,
    screenshotURLs: [
      `1.webp`,
      `2.webp`,
      `3.webp`,
      `4.webp`,
      `5.webp`,
      `6.webp`,
      `7.webp`,
      `8.webp`,
      `9.webp`,
      `10.webp`,
      `11.webp`,
      `12.webp`,
    ],
    screenshotSizes: {
      "2.webp": { width: 1600, height: 801 },
      "3.webp": { width: 1600, height: 801 },
      "4.webp": { width: 1600, height: 801 },
      "5.webp": { width: 1600, height: 801 },
      "6.webp": { width: 1600, height: 801 },
      "7.webp": { width: 624, height: 1250 },
      "8.webp": { width: 624, height: 1250 },
      "9.webp": { width: 624, height: 1250 },
      "10.webp": { width: 624, height: 1250 },
      "11.webp": { width: 624, height: 1250 },
      "12.webp": { width: 624, height: 1250 },
    },
    videoURL: `https://youtube.com/embed/IL3M0A7g0SE`,
    period: { from: 2018, to: 2019 },
    madeForName: `Michael Distel`,
    madeForURL: `https://www.linkedin.com/in/michaeldistel/`,
    outcome: `Scaled across 10 countries and hundreds of restaurants; acquired in 2023`,
    outcomeNote: `foodrazor-acquired`,
  },
  {
    title: `Corecircle`,
    slug: `corecircle`,
    kind: `fitness social network with exercise tracking`,
    cardImage: { src: `/img/projects/corecircle/card.webp`, width: 208, height: 450 },
    catalogSlug: `cto-advisory-retainer`,
    role: `Tech Lead`,
    tags: [`Node.js`, `Nest.js`, `Nx monorepo`, `GCP`, `Firebase`, `PostgreSQL`, `Redis`],
    logoImageURL: `/img/projects/corecircle/logo.svg`,
    screenshotURLs: [
      `01-feed.webp`,
      `02-create-workout.webp`,
      `03-profile.webp`,
      `04-discover.webp`,
    ],
    screenshotSize: { width: 460, height: 996 },
    description:
      `Corecircle is a fitness-focused social network with exercise tracking and ML for recommendations. Nastassia Ponomarenko hired me after we worked together on Connectful. I joined a team of mobile developers and built the website, the backend, the architecture and the DevOps. The mobile apps used my real-time and REST APIs.`,
    externalURL: `https://corecircle.com`,
    madeForName: `Nastassia Ponomarenko`,
    madeForURL: `https://www.linkedin.com/in/nastassia-ponomarenko/`,
    period: { from: 2021 },
    outcome: `Scaled to 200K+ users; acquired in 2025`,
    outcomeNote: `corecircle-users`,
  },
  {
    title: `Roley — Make a Movie!`,
    slug: `roley`,
    kind: `multi-video recorder for kids`,
    cardImage: { src: `/img/projects/roley/card.webp`, width: 208, height: 450 },
    catalogSlug: `zero-to-production-saas-mvp`,
    externalURL: `https://makearoley.com`,
    externalURLLabel: `Client's site`,
    description:
      `Multi-video recorder for kids. Pick a script, record scene-by-scene, and the app stitches the clips into a finished movie — with intro/ending credits and 50+ transitions. Full stack: SvelteKit app, ffmpeg.wasm video pipeline, Supabase (Postgres with row-level security, Auth, Storage, Realtime, Edge Functions), AWS S3 + SES, Slack + Mailchimp webhooks. Paired physical craft boxes (scripts, props, costumes) with a digital recorder so the founder's vision of physical play + digital creativity just worked. The screenshots on this page are a portfolio re-imagination I built later; the original client's branding wasn't mine to share.`,
    role: `Full-stack`,
    tags: [
      `SvelteKit`,
      `ffmpeg.wasm`,
      `PostgreSQL`,
      `Supabase`,
      `AWS S3`,
      `AWS SES`,
      `TypeScript`,
      `TailwindCSS`,
      `Docker`,
      `Deno`,
      `Fresh`,
    ],
    logoImageURL: `/img/projects/roley/logo.svg`,
    logoPlate: true,
    logoText: `Roley`,
    screenshotURLs: [
      `01-home-mobile.webp`,
      `02-scripts-mobile.webp`,
      `03-script-detail-mobile.webp`,
      `04-my-movies-mobile.webp`,
      `05-editor-mobile.webp`,
      `06-recorder-mobile.webp`,
      `07-processing-mobile.webp`,
      `08-watch-mobile.webp`,
      `09-auth-mobile.webp`,
    ],
    screenshotSize: { width: 780, height: 1688 },
    period: { from: 2023, to: 2025 },
    madeForName: `Lila King`,
    madeForURL: `https://www.linkedin.com/in/lila-king-66b94b`,
    outcome:
      `Built the MVP end to end. The client changed course to an offline business just before launch.`,
  },
  {
    title: `Sogroya Dose Reminder`,
    slug: `sogroya`,
    kind: `multilingual medication reminders`,
    catalogSlug: `zero-to-production-saas-mvp`,
    logoImageURL: `/img/projects/sogroya/logo.svg`,
    logoPlate: true,
    externalURL: `https://sogroyadosereminder.com`,
    // The host's TLS certificate expired on 2026-10-07 (checked 2026-11-15).
    externalURLDead: true,
    description:
      `A four-step multilingual web app for setting once-weekly Sogroya medication reminders on mobile and desktop calendars. I built the SvelteKit + TypeScript SPA, five-language flow (English, French, German, Portuguese, and Japanese), privacy consent, dose/day/time selection, and in-browser ICS generation. Static deployment kept the experience fast, backend-free, and easy to distribute globally.`,
    role: `Full-stack`,
    tags: [`SvelteKit`, `TypeScript`, `Tailwind CSS`, `i18n`, `ICS`, `Vercel`],
    screenshotURLs: [`01-home.webp`, `02-consent.webp`, `03-schedule.webp`, `04-download.webp`],
    screenshotSize: { width: 780, height: 1688 },
    period: { from: 2023 },
    madeForName: `Novo Nordisk`,
    madeForURL: `https://www.novonordisk.com/`,
    outcome: `Launched in 2023 for worldwide Novo Nordisk client use.`,
  },
  {
    title: `Connectful`,
    slug: `connectful`,
    kind: `networking app to match like-minded people`,
    cardImage: { src: `/img/projects/connectful/card.webp`, width: 208, height: 450 },
    catalogSlug: `cto-advisory-retainer`,
    role: `Tech Lead`,
    tags: [`Node.js`, `Nest.js`, `Nx monorepo`, `GCP`, `Firebase`, `Firestore`],
    logoImageURL: `/img/projects/connectful/logo.svg`,
    logoOnDark: true,
    screenshotURLs: [`01-connect.webp`, `02-messages.webp`, `03-filters.webp`],
    screenshotSize: { width: 460, height: 996 },
    description:
      `I was the tech lead and worked on the backend for the founder's first app. When I thought we should build something differently, I told her why.\n\nConnectful was a networking app that used machine learning to match like-minded people.`,
    externalURL: `https://connectful.com`,
    externalURLDead: true,
    madeForName: `Nastassia Ponomarenko`,
    madeForURL: `https://www.linkedin.com/in/nastassia-ponomarenko/`,
    period: { from: 2020, to: 2021 },
    outcome: `The founder hired me again for her next app.`,
  },
  {
    title: `GoPingu`,
    slug: `gopingu`,
    kind: `Trello-like app for marketing teams`,
    heroSize: { width: 1600, height: 1000 },
    heroSrcset:
      `/img/projects/gopingu/01-projects-800.webp 800w, /img/projects/gopingu/01-projects.webp 1600w`,
    catalogSlug: `cto-advisory-retainer`,
    role: `Team lead & tech lead (full-stack)`,
    tags: [`Angular`, `Node.js`, `Firebase`, `Firestore`],
    logoImageURL: `/img/projects/gopingu/logo.svg`,
    screenshotURLs: [
      `01-projects.webp`,
      `02-task.webp`,
      `03-projects-menu-mobile.webp`,
      `04-projects-list-mobile.webp`,
      `05-architecture.webp`,
    ],
    screenshotSizes: {
      "02-task.webp": { width: 1600, height: 1000 },
      "03-projects-menu-mobile.webp": { width: 730, height: 1292 },
      "04-projects-list-mobile.webp": { width: 734, height: 1298 },
      "05-architecture.webp": { width: 1600, height: 1277 },
    },
    description:
      `I helped the client hire a team and led it through development of GoPingu, a Trello-like app for marketing teams. I designed the system. The team built the tools for managing tasks.`,
    externalURL: `https://app.gopingu.com`,
    externalURLDead: true,
    period: { from: 2018 },
    madeForName: `Peter Visser`,
    madeForURL: `https://www.linkedin.com/in/peter-visser-04331820a/`,
    outcome:
      `Marketing teams could pick a project template from a marketplace and work on tasks together in real time.`,
  },
  {
    title: `Microwork`,
    slug: `microwork`,
    kind: `classification platform for freelancers`,
    heroSize: { width: 1600, height: 1049 },
    heroSrcset:
      `/img/projects/microwork/01-public-stream-800.webp 800w, /img/projects/microwork/01-public-stream.webp 1600w`,
    catalogSlug: `cto-advisory-retainer`,
    externalURL: `https://microwork.io`,
    externalURLDead: true,
    description:
      `I led the frontend work on a team that took Microwork from a broken prototype to a working app. I built the frontend in AngularJS and part of the backend alongside other developers.\n\nThe client brought the text classification platform to market and earned revenue. Freelancers got paid for sorting text into categories.`,
    role: `Team lead & tech lead (full-stack)`,
    tags: [`AngularJS`, `Node.js`, `Express.js`, `MongoDB`, `AWS EC2`],
    logoImageURL: `/img/projects/microwork/logo.svg`,
    logoOnDark: true,
    screenshotURLs: [
      `01-public-stream.webp`,
      `02-tasks-overview.webp`,
      `03-task-details.webp`,
      `04-payment-info.webp`,
      `05-text-classification.webp`,
      `06-task-completed.webp`,
      `07-review-answers.webp`,
    ],
    screenshotSizes: {
      "02-tasks-overview.webp": { width: 1600, height: 957 },
      "03-task-details.webp": { width: 1600, height: 944 },
      "04-payment-info.webp": { width: 1600, height: 839 },
      "05-text-classification.webp": { width: 1600, height: 918 },
      "06-task-completed.webp": { width: 1600, height: 839 },
      "07-review-answers.webp": { width: 1600, height: 918 },
    },
    period: { from: 2015, to: 2016 },
    madeForName: `Andy Gough`,
    madeForURL: `https://www.linkedin.com/in/andy-gough-bb262b55/`,
  },
  {
    title: `CallTrack`,
    slug: `calltrack`,
    kind: `AngularJS call-analytics SaaS`,
    heroSize: { width: 1600, height: 1749 },
    externalURL: `https://ctrk.net`,
    externalURLDead: true,
    description:
      `Analyze calls data from your call center and manage phone numbers based on various rules.\n\nI built the frontend of this call-analytics SaaS in AngularJS: the screens for call data and for managing phone numbers by rules.`,
    role: `Frontend`,
    tags: [`AngularJS`],
    logoImageURL: `/img/projects/calltrack/logo.svg`,
    screenshotURLs: [
      `01-dashboard.webp`,
      `02-call-history.webp`,
      `03-rules.webp`,
      `04-add-rule.webp`,
      `05-settings.webp`,
      `06-code-snippet.webp`,
      `07-apps.webp`,
    ],
    screenshotSizes: {
      "02-call-history.webp": { width: 1600, height: 767 },
      "03-rules.webp": { width: 1600, height: 740 },
      "04-add-rule.webp": { width: 1600, height: 1135 },
      "05-settings.webp": { width: 1600, height: 1017 },
      "06-code-snippet.webp": { width: 1600, height: 775 },
      "07-apps.webp": { width: 1600, height: 742 },
    },
    period: { from: 2014 },
    madeForName: `Thomas Wusatiuk`,
    madeForURL: `https://www.linkedin.com/in/wusatiuk/`,
  },
  {
    title: `Sajari`,
    slug: `sajari`,
    kind: `AngularJS dashboard`,
    heroSize: { width: 1600, height: 998 },
    heroSrcset:
      `/img/projects/sajari/01-dashboard-800.webp 800w, /img/projects/sajari/01-dashboard.webp 1600w`,
    role: `Frontend`,
    externalURL: `https://sajari.com`,
    externalURLDead: true,
    description:
      `Dashboard single-page application for search and recommendations engine as a service.\n\nI built the dashboard, a single-page AngularJS app for Sajari's search and recommendations service.`,
    tags: [`AngularJS`],
    logoImageURL: `/img/projects/sajari/logo.svg`,
    screenshotURLs: [
      `01-dashboard.webp`,
      `02-install.webp`,
      `03-search.webp`,
      `04-edit-engine.webp`,
      `05-setup-guide.webp`,
    ],
    screenshotSizes: {
      "02-install.webp": { width: 1600, height: 1000 },
      "03-search.webp": { width: 1600, height: 1000 },
      "04-edit-engine.webp": { width: 1600, height: 1000 },
      "05-setup-guide.webp": { width: 1600, height: 1000 },
    },
    period: { from: 2014 },
    companyOutcome: {
      text: `Later renamed Search.io and acquired by Algolia in 2022`,
      href:
        `https://www.algolia.com/about/news/algolia-disrupts-market-with-search-io-acquisition-ushering-in-a-new-era-of-search-and-discovery`,
    },
    madeForName: `Hamish Ogilvy`,
    madeForURL: `https://www.linkedin.com/in/hamishogilvy/`,
  },
  {
    title: `Node.js API Code Review`,
    slug: `code-review`,
    kind: `callbacks and code style report`,
    heroSize: { width: 1600, height: 1090 },
    heroSrcset:
      `/img/projects/code-review/01-branches-and-commits-800.webp 800w, /img/projects/code-review/01-branches-and-commits.webp 1600w`,
    catalogSlug: `codebase-health-audit`,
    externalURL: `https://spy4x.github.io/pb-code-review`,
    externalURLLabel: `Read the audit report`,
    description:
      `Code review report for a Node.js REST API codebase. The report covered deeply nested callbacks and inconsistent code style. After the report I interviewed seven Node.js developers in two weeks and hired the one who took the code forward.`,
    role: `Audit and hiring`,
    period: { from: 2017 },
    tags: [`Node.js`, `Express.js`],
    logoImageURL: `/img/projects/code-review/logo.svg`,
    logoOnDark: true,
    screenshotURLs: [`01-branches-and-commits.webp`, `02-codebase.webp`, `03-recommendations.webp`],
    screenshotSizes: {
      "02-codebase.webp": { width: 1600, height: 1097 },
      "03-recommendations.webp": { width: 1600, height: 1097 },
    },
  },
]

/** The project with this slug; throws on a typo. */
export function requireProject(slug: string): Project {
  const project = PROJECTS.find((p) => p.slug === slug)
  if (!project) throw new Error(`content/projects.ts: no client project "${slug}"`)
  return project
}

/** The sources of the projects' `outcome` claims, by `outcomeNote` id. */
const OUTCOME_NOTES: Readonly<Record<string, { text: string; href: string }>> = {
  "foodrazor-acquired": {
    text:
      `Acquired by OrderEZ, reported by e27 in February 2023. The 10 countries and hundreds of restaurants come from the client's internal project data.`,
    href: `https://e27.co/fb-ops-management-platform-orderez-acquires-foodrazor-20230216/`,
  },
  "corecircle-users": {
    text:
      `The founder said 200K users in her June 2022 interview. The founder told me about the acquisition in April 2025.`,
    href: `https://foundersfeature.substack.com/p/founders-feature-054-corecircle`,
  },
}

/** The note with this id; throws on a typo, so a project naming a missing note fails loudly. */
export function requireOutcomeNote(id: string): { text: string; href: string } {
  const note = OUTCOME_NOTES[id]
  if (!note) throw new Error(`content/projects.ts: no outcome note "${id}"`)
  return note
}

/** A project's name without its tagline: `Roley — Make a Movie!` is `Roley`. */
export function projectShortName(project: Project): string {
  return project.title.split(` — `)[0]
}

/**
 * The client projects a buyer sees first, in the order `/work` shows them. A project is a
 * highlight when it is from 2018 or later and has either an outcome a visitor can check or a client
 * review about work a buyer would hire for today. Every other project is in the archive.
 */
export const HIGHLIGHT_SLUGS: readonly string[] = [
  `smartlite`,
  `foodrazor`,
  `corecircle`,
  `truth-or-dare`,
  `roley`,
  `connectful`,
]

/** The highlight projects in {@link HIGHLIGHT_SLUGS} order; throws on a typo. */
export function highlightProjects(): Project[] {
  return HIGHLIGHT_SLUGS.map(requireProject)
}

/**
 * Every project that is not a highlight, newest first by `period.from`; projects that start in the
 * same year keep their order in {@link PROJECTS}.
 */
export function archiveProjects(): Project[] {
  return PROJECTS
    .filter((p) => !HIGHLIGHT_SLUGS.includes(p.slug))
    .toSorted((a, b) => (b.period?.from ?? 0) - (a.period?.from ?? 0))
}

/**
 * A screenshot's caption, from its file name when the name says what it shows (`01-dashboard.png`
 * is "Dashboard", `05-editor-mobile.webp` is "Editor (mobile)"), otherwise "Screenshot 3 of 12".
 */
export function screenshotCaption(file: string, index: number, total: number): string {
  const words = file
    .replace(/\.[a-z0-9]+$/i, ``)
    .replace(/^\d+[-_]?/, ``)
    .replace(/[-_]mobile$/i, ` (mobile)`)
    .replace(/[-_]+/g, ` `)
    .trim()
  if (!/[a-z]/i.test(words)) return `Screenshot ${index + 1} of ${total}`
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** One entry per screenshot of a project, its caption doubling as the `alt` text. */
export function projectScreenshots(
  project: Project,
): { src: string; alt: string; width?: number; height?: number }[] {
  if (!project.screenshotURLs) return []
  const total = project.screenshotURLs.length
  return project.screenshotURLs.map((file, index) => {
    const size = project.screenshotSizes?.[file] ??
      (index === 0 ? project.heroSize : undefined) ?? project.screenshotSize
    return {
      src: `/img/projects/${project.slug}/${file}`,
      alt: screenshotCaption(file, index, total),
      width: size?.width,
      height: size?.height,
    }
  })
}

/** Up to `count` client projects sold under the service `slug`, highlights first. */
export function projectsForCatalog(slug: string, count = 3): Project[] {
  return [...highlightProjects(), ...archiveProjects()]
    .filter((p) => p.catalogSlug === slug)
    .slice(0, count)
}
