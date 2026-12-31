const PIPELINES = `https://ci.antonshubin.com/repos`

/** Only the spotlight offers the full-size poster. Cards load the smallest file. */
function clip(slug: string, title: string) {
  const path = `/video/tools/${slug}`
  return {
    title,
    width: 1280,
    height: 800,
    src: slug === SPOTLIGHT ? `${path}/poster.webp` : `${path}/poster-640.webp`,
    srcset: slug === SPOTLIGHT
      ? `${path}/poster-640.webp 640w, ${path}/poster.webp 1280w`
      : undefined,
    sources: [
      { src: `${path}/demo.webm`, type: `video/webm` },
      { src: `${path}/demo.mp4`, type: `video/mp4` },
    ],
  }
}

export const SPOTLIGHT = `seed`

const pursekinPoster = {
  src: `/video/tools/pursekin/poster-640.webp`,
  alt:
    `Pursekin's Accounts screen for a sample household in the light theme: one total in euros at the top, then a Bangkok account in baht, a London account in pounds and a salary account in euros.`,
  width: 1280,
  height: 800,
} as const

const toreadCover = {
  src: `/img/tools/toread-today/1-720.webp`,
  alt: `Links list with filters, tags and monthly statistics`,
  width: 1600,
  height: 1306,
} as const

/** Public tools in page order. Line and text sections keep their media off the index. */
export const TOOLS = {
  seed: {
    name: `Seed`,
    job: `SaaS starter`,
    status: `wip`,
    headline: `The groundwork every SaaS needs, already built.`,
    lede:
      `Seed is the repository I start client MVPs from: teams, billing per member, realtime, an offline app and an admin area, on one server you own. Clone it and change it; it is MIT-licensed.`,
    live: { label: `Open the live demo`, href: `https://seedsaas.com` },
    ciUrl: `${PIPELINES}/15`,
    media: clip(`seed`, `Seed, from cloning the repository to the app and the admin panel`),
  },
  pursekin: {
    name: `Pursekin`,
    job: `finance tracker for a person or a family, in any mix of currencies`,
    status: `beta`,
    proof: `Sign-up is open.`,
    live: { label: `Open pursekin.com`, href: `https://pursekin.com` },
    ciUrl: `${PIPELINES}/1`,
    media: pursekinPoster,
    kind: `app`,
    summary:
      `A finance tracker for a person or a family, in any mix of currencies: every transaction keeps its original amount next to the converted one. Live at pursekin.com with sign-up open, and free to run on your own server under AGPL-3.0. Built on Seed, my SaaS starter.`,
    deployable: true,
    appCategory: `FinanceApplication`,
    catalogSlug: `zero-to-production-saas-mvp`,
    repo: `spy4x/pursekin`,
    programmingLanguage: `TypeScript`,
    builtOn: `seed`,
    headline: `Every currency, one total, for the whole household.`,
    lede:
      `Pursekin is an open-source finance tracker for a person or a family, in any mix of currencies. Sign-up is open. Use the paid cloud or run it free on your own server.`,
    pageTitle: `Pursekin: a budget app for many currencies`,
    website: `https://pursekin.com`,
    demo: { label: `Try the demo`, href: `https://demo.pursekin.com` },
    selfHost: {
      label: `Docker Compose guide`,
      href: `https://pursekin.com/docs/self-host`,
    },
    proofLinks: [
      { label: `See the price`, href: `https://pursekin.com/pricing` },
    ],
    clip: {
      title: `Pursekin: baht, pounds and euros in one household`,
      caption:
        `One household with accounts in baht, pounds and euros, and one total in euros. The figures are sample data.`,
      poster: {
        ...pursekinPoster,
        src: `/video/tools/pursekin/poster.webp`,
        srcset: `${pursekinPoster.src} 640w, /video/tools/pursekin/poster.webp 1280w`,
      },
    },
  },
  issuemill: {
    name: `Issuemill`,
    job: `runs AI coding agents on your GitHub issues`,
    status: `in-use`,
    proof: `Runs the agent work on my own projects.`,
    live: { label: `See issuemill.com`, href: `https://issuemill.com` },
    media: clip(`issuemill`, `Issuemill: a second agent reviews the change before it merges`),
  },
  mig: {
    name: `mig`,
    job: `tiny self-hosted meeting scheduler`,
    status: `in-use`,
    proof: `Powers my own booking link at meet.antonshubin.com.`,
    live: { label: `Open my live booking page`, href: `/book` },
    ciUrl: `${PIPELINES}/12`,
    version: `v2.0.0`,
    install: `docker pull antonshubin/mig:v2.0.0`,
    latestFrom: `https://hub.docker.com/v2/repositories/antonshubin/mig/tags?page_size=100`,
    media: clip(`mig`, `Booking a meeting with mig`),
  },
  oko: {
    name: `oko`,
    job: `one page for every self-hosted service, with its status and 30-day uptime from gatus`,
    status: `in-use`,
    proof: `I built it for my own servers and run it at dash.antonshubin.com.`,
    live: { label: `Open the live dashboard`, href: `https://dash.antonshubin.com` },
    ciUrl: `${PIPELINES}/7`,
    media: clip(`oko`, `oko: add a service to config.json, reload, search the dashboard`),
  },
  "preact-components": {
    name: `preact-components`,
    job: `server-rendered Preact and Tailwind components`,
    status: `beta`,
    proof: `Every component runs in the live UI guide, with its code beside it.`,
    live: { label: `Open the live UI guide`, href: `https://ui.antonshubin.com` },
    ciUrl: `${PIPELINES}/9`,
    media: clip(`preact-components`, `A tour of the preact-components live guide`),
  },
  "caldav-mcp": {
    name: `caldav-mcp`,
    job: `MCP server that lets AI assistants read and write CalDAV events and tasks`,
    status: `in-use`,
    repoUrl: `https://github.com/spy4x/caldav-mcp`,
    ciUrl: `${PIPELINES}/6`,
    media: clip(`caldav-mcp`, `caldav-mcp: an assistant answers what is on today's task list`),
  },
  rostok: {
    name: `rostok`,
    job: `one-command scaffolder for a self-hosted homelab`,
    status: `in-use`,
    proof:
      `Deploys my own servers: four instances in different regions, each running a different set of services.`,
    install: `deno install -g -A -n rostok jsr:@rostok/cli@1.37.0`,
    ciUrl: `${PIPELINES}/2`,
    media: clip(`rostok`, `rostok: install, run the wizard, deploy, open the service`),
  },
  dotfiles: {
    name: `My AI agent workflow`,
    job: `How I check the code AI agents write and limit what they spend`,
    status: `in-use`,
  },
  "ts-libs": {
    name: `ts-libs`,
    job: `tested TypeScript building blocks for web-standards back ends`,
    status: `ready`,
    proof:
      `Seed, my SaaS starter, imports ten of these packages; mig, my meeting scheduler, seven; and this site seven.`,
    version: `1.174.0`,
    install: `deno add jsr:@spy4x/server@1.174.0`,
    latestFrom: `https://jsr.io/@spy4x/server/meta.json`,
    ciUrl: `${PIPELINES}/10`,
    media: clip(`ts-libs`, `ts-libs: time zones, money and form input`),
  },
  zond: {
    name: `zond`,
    job: `internal health probe bridge for services behind SSO proxies`,
    status: `in-use`,
    repoUrl: `https://github.com/spy4x/zond`,
    ciUrl: `${PIPELINES}/5`,
    media: clip(`zond`, `zond: add services, start it, ask which ones are up`),
  },
  "caldav-tasks-web": {
    name: `caldav-tasks-web`,
    job: `web UI for CalDAV VTODO tasks`,
    status: `wip`,
    proof:
      `Tested against Radicale 3.5.4 and in Chromium. Stalwart 0.16 is in daily use, not in CI; other servers are untested.`,
    ciUrl: `${PIPELINES}/14`,
    version: `v1.10.0`,
    install: `docker pull antonshubin/caldav-tasks-web:v1.10.0`,
    latestFrom:
      `https://hub.docker.com/v2/repositories/antonshubin/caldav-tasks-web/tags?page_size=100`,
    media: clip(
      `caldav-tasks-web`,
      `caldav-tasks-web: quick add, subtasks, keyboard reorder, a repeating task, complete and undo`,
    ),
  },
  "air-quality-sensor": {
    name: `Air Quality Sensor`,
    job: `DIY ESP32-based air quality monitoring system`,
    status: `archived`,
    pageTitle: `Air Quality Sensor: DIY ESP32 air quality monitor`,
    summary:
      `DIY ESP32-based air quality monitoring system measuring PM1.0, PM2.5, PM10 particles, CO2, temperature, and humidity. Supports smart home automation and real-time alerts.`,
    kind: `device`,
    repo: `spy4x/air-quality-sensor`,
    runtime: `An ESP32 microcontroller`,
    programmingLanguage: `C++`,
  },
  "toread-today": {
    name: `Toread.Today`,
    job: `a cloud tool to organise things to read or watch later`,
    status: `archived`,
    live: { label: `Open it (still online, not maintained)`, href: `https://toread-today.web.app` },
    media: toreadCover,
    pageTitle: `Toread.Today: organise things to read or watch later`,
    summary:
      `A cloud tool to organise things to read/watch later. Priorities, tags, statuses and other fancy stuff. Web, Desktop & Mobile app, browser extension.`,
    kind: `app`,
    deployable: true,
    appCategory: `ProductivityApplication`,
    screenshots: [
      {
        ...toreadCover,
        src: `/img/tools/toread-today/1.webp`,
        srcset: `${toreadCover.src} 720w, /img/tools/toread-today/1.webp 1600w`,
      },
      {
        src: `/img/tools/toread-today/2.webp`,
        srcset: `/img/tools/toread-today/2-720.webp 720w, /img/tools/toread-today/2.webp 1600w`,
        alt: `Tags list with colours and link counts`,
        width: 1600,
        height: 1307,
      },
      {
        src: `/img/tools/toread-today/3.webp`,
        srcset: `/img/tools/toread-today/3-720.webp 720w, /img/tools/toread-today/3.webp 1600w`,
        alt: `Fast Add & Import: saving a link with the bookmarklet`,
        width: 1600,
        height: 1306,
      },
    ],
  },
} as const

export const SECTIONS = [
  {
    id: `products`,
    title: `Products I build and run`,
    kind: `media`,
    slugs: [`pursekin`, `issuemill`],
  },
  {
    id: `running`,
    title: `Running right now`,
    intro: `You can open each of these now.`,
    kind: `media`,
    slugs: [`mig`, `oko`, `preact-components`],
  },
  {
    id: `terminal`,
    title: `In the terminal`,
    kind: `media`,
    slugs: [`caldav-mcp`, `rostok`, `dotfiles`],
  },
  {
    id: `under-the-hood`,
    title: `Under the hood`,
    kind: `text`,
    slugs: [`ts-libs`, `zond`],
  },
  {
    id: `being-built`,
    title: `Being built`,
    kind: `line`,
    slugs: [`caldav-tasks-web`],
  },
] as const

/** Behind the closed `Archived` disclosure at the end. */
export const ARCHIVE = [`air-quality-sensor`, `toread-today`] as const
