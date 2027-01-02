import { SEED_PAGE } from "./tool-seed.ts"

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

/** Tools with their own pages, in hub order. */
export const TOOLS = {
  seed: {
    name: `Seed`,
    job: `SaaS starter`,
    status: `in-use`,
    headline: `The groundwork every SaaS needs, already built.`,
    lede:
      `Seed is my MIT-licensed SaaS starter with teams, billing per member and an offline web app. I use it in production for Pursekin, my finance tracker. Seed itself is still a release candidate.`,
    live: { label: `Open the live demo`, href: `https://app.seedsaas.com` },
    ciUrl: `${PIPELINES}/15`,
    media: clip(`seed`, `Seed, from cloning the repository to the app and the admin panel`),
    ...SEED_PAGE,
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
    features: [
      {
        title: `Every currency, one total`,
        text:
          `Keep accounts in any currency. Each transaction keeps its original amount next to the converted one, so a later exchange rate never rewrites your history.`,
      },
      {
        title: `Made for households`,
        text:
          `Share the budget with your partner or family, each with their own role, and see every change live.`,
      },
      {
        title: `Bring your history`,
        text:
          `Import statements from your bank as CSV, OFX, QFX, QIF, CAMT.053 or MT940, or move over from YNAB, Actual Budget or Firefly III.`,
      },
      {
        title: `Yours to host, or ours`,
        text:
          `Free and open source to run on your own server with Docker Compose. If you would rather not run a server, use the cloud.`,
      },
    ],
    fits: [
      {
        text:
          `Built on Seed, my SaaS starter, so sign-in, households with roles, live updates, the offline app, billing and the admin panel came with it.`,
        href: `/tools/seed`,
      },
    ],
    works: [
      `Income, expenses and split entries, each with its original amount`,
      `Transfers between accounts, across currencies`,
      `Monthly limits or envelopes for each category`,
      `Savings goals`,
      `Bank statement import, and moving from YNAB, Actual Budget and Firefly III`,
      `Shared households: invite people and give each a role, from viewer to owner`,
      `Live updates on every device, and an app that opens offline`,
      `A Telegram bot for adding entries`,
      `An API with tokens`,
      `Sign-in with email, passkeys and two-factor authentication`,
      `The app and its website in nine languages`,
      `Running on your own server with Docker Compose`,
    ],
    notYet: [`Connecting an AI assistant to your accounts`],
    useIf: [
      `You keep money in more than one currency and want one total.`,
      `You share a budget with a partner or family and want each person to have their own role.`,
      `You want to leave YNAB or Actual Budget and keep your history.`,
    ],
    dontUseIf: [
      `You want it connected to your bank: Pursekin has no bank connection.`,
      `You want an app from a store: Pursekin installs from the browser.`,
    ],
  },
  issuemill: {
    name: `Issuemill`,
    job: `runs AI coding agents on your GitHub issues`,
    status: `in-use`,
    proof: `Runs the agent work on my own projects.`,
    live: { label: `See issuemill.com`, href: `https://issuemill.com` },
    media: clip(`issuemill`, `Issuemill: a second agent reviews the change before it merges`),
    kind: `app`,
    summary:
      `Runs Claude Code agents on GitHub issues, on your own Linux machine. It takes the next issue by priority, a second agent reviews every change against written rules, and a daily limit caps the spend. I use it every day on my own projects, and I can set it up and run it for your team.`,
    deployable: true,
    appCategory: `DeveloperApplication`,
    runtime: `Your own Linux machine, on your own Claude Code subscription`,
    builtOn: `seed`,
    headline: `AI agents on real GitHub issues, with a reviewer and a daily budget.`,
    lede:
      `Issuemill runs Claude Code agents on your GitHub issues, on your own Linux machine. A second agent reviews every change before it merges, and a daily limit caps the spend.`,
    pageTitle: `Issuemill: AI coding agents on GitHub issues`,
    website: `https://issuemill.com`,
    clip: {
      title: `Issuemill: a second agent reviews the change before it merges`,
      caption:
        `50\u00a0s, with captions and music: the reviewer finds a missing case, the first agent fixes it and adds a test, the checks pass and the change merges. The run is sample data.`,
      poster: {
        src: `/video/tools/issuemill/poster.webp`,
        srcset:
          `/video/tools/issuemill/poster-640.webp 640w, /video/tools/issuemill/poster.webp 1280w`,
        alt:
          `A finished run's page in Issuemill's panel in the dark theme, on sample data: Done, its pull request merged, then what happened, the pull request and the progress notes, with the reviewer asking for a fix.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT50S`, uploadDate: `2026-12-10` },
    },
    features: [
      {
        title: `Takes the next issue`,
        text:
          `It picks the next issue by priority from the projects you register and opens a pull request for it.`,
      },
      {
        title: `A reviewer before every merge`,
        text: `A second agent checks every change against your written rules before it merges.`,
      },
      {
        title: `A daily limit`,
        text:
          `A daily limit caps the spend, and the panel shows what runs, what waits for you and what it cost.`,
      },
    ],
    fits: [{ text: `Built on Seed, my SaaS starter.`, href: `/tools/seed` }],
    works: [
      `The next issue picked by priority, one per run`,
      `A reviewer agent before every merge`,
      `A daily limit that caps the spend`,
      `A run's page that follows a working agent live`,
      `Questions for you in one place, answered in the panel, on a computer or a phone`,
      `A daily digest: what merged and what waits for you`,
      `A read-only MCP server over the same data`,
    ],
    notYet: [
      `Sign-ups: today I set it up for you`,
      `Its source, which will open under AGPL-3.0, free to run on your own server`,
    ],
    useIf: [
      `Your team works from GitHub issues and wants AI agents to take some of them, with a reviewer and a daily budget.`,
      `You want me to set up the same workflow on your repositories, with your rules and your budget.`,
    ],
    dontUseIf: [
      `You want to install it yourself today: its source is not public yet.`,
      `Your team's work is not tracked in GitHub issues: each run starts from one.`,
    ],
    posts: [
      {
        label: `How I run my development with a background lead`,
        href: `/blog/background-lead-ai-agents`,
      },
    ],
  },
  "caldav-mcp": {
    name: `caldav-mcp`,
    job: `remote MCP server with OAuth for CalDAV`,
    status: `in-use`,
    repoUrl: `https://github.com/spy4x/caldav-mcp`,
    ciUrl: `${PIPELINES}/6`,
    media: clip(`caldav-mcp`, `caldav-mcp: an assistant answers what is on today's task list`),
    pageTitle: `caldav-mcp: MCP server for CalDAV events and tasks`,
    summary:
      `Your assistant can search all calendars in one call or pick a few. It can create, edit and delete tasks and events. Calendar subscriptions are read-only and need a CalDAV server that supports ?export.`,
    kind: `service`,
    deployable: true,
    appCategory: `DeveloperApplication`,
    useIf: [
      `Your CalDAV server accepts a username and password over HTTP Basic authentication.`,
    ],
    dontUseIf: [
      `Your calendar provider requires OAuth, or you need contacts (CardDAV) or several users on one instance.`,
    ],
    repo: `spy4x/caldav-mcp`,
    runtime:
      `Deno 2, a single binary or the Docker image antonshubin/caldav-mcp, with no npm install`,
    programmingLanguage: `TypeScript`,
    headline: `Ask your AI assistant what’s due across your calendars.`,
    lede:
      `Web, phone and desktop clients can sign in to caldav-mcp with OAuth. It connects to your CalDAV server with a username and password.`,
    clip: {
      title: `caldav-mcp: an assistant answers what is on today's task list`,
      caption:
        `51\u00a0s, with captions and music: a real exchange between an assistant and a demo calendar, answering what is on today's task list.`,
      poster: {
        src: `/video/tools/caldav-mcp/poster.webp`,
        srcset:
          `/video/tools/caldav-mcp/poster-640.webp 640w, /video/tools/caldav-mcp/poster.webp 1280w`,
        alt:
          `A chat app named Assistant, connected to caldav-mcp with 13 tools and a demo calendar, before the first question: What can I help with? Its footer says it is a replay of a real exchange with claude-sonnet-5-5, caldav-mcp 1.6.0 and a demo Radicale calendar.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT51S`, uploadDate: `2026-10-22` },
    },
  },
  mig: {
    name: `mig`,
    job: `tiny self-hosted meeting scheduler`,
    status: `in-use`,
    proof: `Powers my own booking link at meet.antonshubin.com.`,
    live: { label: `Open my live booking page`, href: `/book` },
    ciUrl: `${PIPELINES}/12`,
    version: `v2.2.2`,
    install: `docker pull antonshubin/mig:v2.2.2`,
    latestFrom: `https://hub.docker.com/v2/repositories/antonshubin/mig/tags?page_size=100`,
    media: clip(`mig`, `Booking a meeting with mig`),
    pageTitle: `mig: tiny self-hosted meeting scheduler`,
    summary:
      `миг (moment) — tiny self-hosted meeting scheduler, built on web standards. One owner, one link, no database. It stores bookings in a JSON file and emails both of you a calendar invite and a cancel link. You can also have mig add bookings to your CalDAV calendar.`,
    headline: `One owner, one link, no database.`,
    lede:
      `A visitor picks a free slot, and you both get an email with a calendar invite and a cancel link.`,
    repo: `spy4x/mig`,
    registry: `Docker Hub`,
    registryUrl: `https://hub.docker.com/r/antonshubin/mig`,
    runtime: `Deno, in Docker or as a standalone binary`,
    programmingLanguage: `TypeScript`,
    deployable: true,
    appCategory: `BusinessApplication`,
    useIf: [`You want one booking link for yourself.`],
    dontUseIf: [
      `You need teams, payments, several event types, other calendar events to block slots or thousands of bookings a day.`,
    ],
    features: [
      {
        title: `Nothing to operate`,
        text:
          `One small container, bookings in one JSON file you can cat and back up. No database, no accounts, no admin UI.`,
      },
      {
        title: `Config is code`,
        text:
          `Working hours, days off, slot length and the meeting link are environment variables. Change them, restart, done.`,
      },
      {
        title: `Both clocks, everywhere`,
        text:
          `Guests see times in their own time zone. Your emails show your time and the guest's side by side.`,
      },
      {
        title: `Invite and cancel built in`,
        text:
          `Every confirmation carries an .ics invite and a cancel link. Optional push notifications through NTFY. You can also have mig add bookings to your CalDAV calendar and remove them when cancelled.`,
        shot: {
          src: `/img/tools/mig/email-confirmation.webp`,
          srcset:
            `/img/tools/mig/email-confirmation-760.webp 760w, /img/tools/mig/email-confirmation.webp 1200w`,
          alt:
            `The guest's confirmation email: subject "Booking confirmed", the meeting's date and time in Berlin time, the meeting link, a note about the attached calendar invite, and a cancel link.`,
          width: 1200,
          height: 985,
        },
      },
      {
        title: `No stranger's text in the guest's inbox`,
        text:
          `Anyone can type any address into the form, so mail to that address says only when the meeting is, with whom, where and how to cancel. The name, the notes and the cancel reason reach you alone.`,
      },
      {
        title: `Embeds anywhere`,
        text:
          `/embed drops the whole flow into an iframe on your site, resizes itself and takes your site's theme with ?theme=.`,
      },
    ],
    clip: {
      title: `Booking a meeting with mig`,
      caption:
        `49\u00a0s, with captions and music: a guest picks a day and a time shown in their own time zone, types a name and an email, books with one click, and you both get an email with the meeting link, a cancel link and a calendar invite.`,
      poster: {
        src: `/video/tools/mig/poster.webp`,
        srcset: `/video/tools/mig/poster-640.webp 640w, /video/tools/mig/poster.webp 1280w`,
        alt:
          `mig's booking page: Book a meeting with Jane Doe, a 30-minute call, with step 1, Choose a date, above the October 2026 calendar.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT49S`, uploadDate: `2026-10-22` },
    },
  },
  rostok: {
    name: `rostok`,
    job: `one-command scaffolder for a self-hosted homelab`,
    status: `in-use`,
    proof:
      `Deploys my own servers: four instances in different regions, each running a different set of services.`,
    registry: `JSR`,
    registryUrl: `https://jsr.io/@rostok/cli`,
    version: `1.37.0`,
    install: `deno install -g -A -n rostok jsr:@rostok/cli@1.37.0`,
    ciUrl: `${PIPELINES}/2`,
    media: clip(`rostok`, `rostok: install, run the wizard, deploy, open the service`),
    pageTitle: `rostok: one-command self-hosted homelab scaffolder`,
    summary:
      `росток (sprout) — one-command scaffolder for a self-hosted homelab from a curated service catalog. The CLI writes your servers/, config.json, and .env files. Once you set up a key with rostok env setup, rostok encrypts each change to .env in .env.age. Commit only the encrypted copy.`,
    kind: `cli`,
    repo: `spy4x/rostok`,
    deployable: true,
    appCategory: `DeveloperApplication`,
    headline: `Scaffold a self-hosted homelab from a curated catalog.`,
    lede:
      `Run rostok in an empty folder and answer a few questions: the server's name, its SSH address, your domain and email. The wizard turns that into a Git repo with one folder per server, and a deploy copies the files to the server over SSH and starts them with Docker Compose.`,
    clip: {
      title: `rostok: install, run the wizard, deploy, open the service`,
      caption:
        `1\u00a0min 28\u00a0s, with captions and music: install rostok, answer the wizard, pick Traefik and OmniTools from the catalog, deploy to the server, then use OmniTools at its own HTTPS address.`,
      poster: {
        src: `/video/tools/rostok/poster.webp`,
        srcset: `/video/tools/rostok/poster-640.webp 640w, /video/tools/rostok/poster.webp 1280w`,
        alt:
          `rostok's wizard in a terminal: server 'home' created at /home/jane/homelab/servers/home, then the stack picker with omni-tools and traefik selected among open-webui, pangolin, piped, playwright, searxng, stalwart, syncthing and traggo.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT1M28S`, uploadDate: `2026-10-22` },
    },
    useIf: [
      `You run Docker on one to a few machines (an old PC, a homelab, or a small company replacing SaaS) and want the setup in a Git repo.`,
    ],
    dontUseIf: [
      `You run a big company's fleet: rostok stays small and homelab-shaped.`,
    ],
    programmingLanguage: `TypeScript`,
  },
  oko: {
    name: `oko`,
    job: `one page for every self-hosted service, with its status and 30-day uptime from gatus`,
    status: `in-use`,
    proof: `I built it for my own servers and run it at dash.antonshubin.com.`,
    live: { label: `Open the live dashboard`, href: `https://dash.antonshubin.com` },
    ciUrl: `${PIPELINES}/7`,
    media: clip(`oko`, `oko: add a service to config.json, reload, search the dashboard`),
    pageTitle: `oko: self-hosted status dashboard with Gatus uptime`,
    summary:
      `You list your services in one JSON file. oko renders them as one searchable page, and for each service that gatus watches, it shows whether it is up and its uptime over the last 30 days. In oko, press Ctrl+K (Cmd+K on a Mac), type part of a name and press Enter to open that service. The dashboard follows your system's light or dark theme. oko (око, Russian for "eye") is the page you open to find a service and see at a glance that everything is fine.`,
    kind: `service`,
    deployable: true,
    appCategory: `DeveloperApplication`,
    useIf: [
      `You run gatus and want one friendly page for your self-hosted services.`,
    ],
    dontUseIf: [
      `You need a public status page, metrics graphs, or a tool that probes services itself.`,
    ],
    repo: `spy4x/oko`,
    runtime: `Go, as a static binary in a distroless image`,
    programmingLanguage: `Go`,
    headline:
      `One page for every self-hosted service, with its status and 30-day uptime from gatus.`,
    lede:
      `You list your services in one JSON file. oko renders them as one searchable page, and for each service that gatus watches, it shows whether it is up and its uptime over the last 30 days. In oko, press Ctrl+K (Cmd+K on a Mac), type part of a name and press Enter to open that service. The dashboard follows your system's light or dark theme.`,
    clip: {
      title: `oko: add a service to config.json, reload, search the dashboard`,
      caption:
        `44\u00a0s, with captions and music: a demo dashboard of Jane Doe's servers, recorded in October 2026, where you paste a new service into config.json, reload to see its card with no restart, filter with /, and read the down and unknown cards. Opening a service from the search and the light theme came later.`,
      poster: {
        src: `/video/tools/oko/poster.webp`,
        srcset: `/video/tools/oko/poster-640.webp 640w, /video/tools/oko/poster.webp 1280w`,
        alt:
          `The oko dashboard titled Jane Doe's servers, with its search box and the Home section at 5/5 healthy and 100.00% over 30 days, above the cards Audiobooks, Git service and Photo library, each with its uptime.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT44S`, uploadDate: `2026-10-22` },
    },
  },
  "caldav-tasks-web": {
    name: `caldav-tasks-web`,
    pageTitle: `caldav-tasks-web: web UI for CalDAV VTODO tasks`,
    job: `web UI for CalDAV VTODO tasks`,
    summary:
      `A web companion to Tasks.org for your own CalDAV server. Open your task lists in a browser (tested in Chromium), on the same server your phone syncs with. One install serves one person. Edit tasks offline and sync when you reconnect. If you set up Web Push, the app server sends reminders.`,
    kind: `app`,
    status: `in-use`,
    proof:
      `Tested against Radicale 3.5.4 and in Chromium. Stalwart 0.16 is in daily use, not in CI; other servers are untested.`,
    deployable: true,
    appCategory: `ProductivityApplication`,
    useIf: [
      `You run a CalDAV server, use Tasks.org on Android, and want the same lists on a computer without a second account.`,
    ],
    dontUseIf: [
      `You want a hosted service with a sign-up: you run the container, and you are the only user.`,
      `You need Firefox or Safari tested: the browser tests run in Chromium only.`,
    ],
    repo: `spy4x/caldav-tasks-web`,
    ciUrl: `${PIPELINES}/14`,
    registry: `Docker Hub`,
    registryUrl: `https://hub.docker.com/r/antonshubin/caldav-tasks-web`,
    version: `v1.10.0`,
    install: `docker pull antonshubin/caldav-tasks-web:v1.10.0`,
    latestFrom:
      `https://hub.docker.com/v2/repositories/antonshubin/caldav-tasks-web/tags?page_size=100`,
    runtime: `Deno, with Hono and Preact`,
    programmingLanguage: `TypeScript`,
    headline: `A web companion to Tasks.org for your own CalDAV server.`,
    lede:
      `Open your task lists in a browser, on the same server your phone syncs with. One install serves one person.`,
    works: [
      `Lists, Today, Upcoming and Search across all lists.`,
      `Add, edit, complete, delete and undo. A quick-add line understands a tag, a time and a priority.`,
      `Subtasks, tags, priority, due and start dates, notes and manual order by drag or keyboard.`,
      `Repeat daily, weekly, monthly or yearly. Count from the due date or the completion date. Set that choice in each app.`,
      `While online, create, rename, recolour and delete lists.`,
      `Works offline: edits made offline are queued and sent when the network returns.`,
      `Install it as an app from your browser. Installation and Web Push need HTTPS or localhost.`,
      `Web Push reminders are off by default. Set them up on the server, then turn them on in Settings on each device. Some devices require you to open the app from the Home Screen.`,
      `Keyboard shortcuts; press ? to see them.`,
    ],
    knownIssue: {
      text:
        `An edit can be lost in rare cases: two offline edits made from the same stale copy, or a task deleted on another device while you edit it.`,
      link: {
        label: `Issue #119`,
        href: `https://github.com/spy4x/caldav-tasks-web/issues/119`,
      },
    },
    media: clip(
      `caldav-tasks-web`,
      `caldav-tasks-web: quick add, subtasks, keyboard reorder, a repeating task, complete and undo`,
    ),
    clip: {
      title:
        `caldav-tasks-web: quick add, subtasks, keyboard reorder, a repeating task, complete and undo`,
      caption:
        `46\u00a0s, with captions and music: demo tasks on a local Radicale, with a quick add, subtasks reordered from the keyboard, a repeating task, a task completed and undone, and the shortcut list.`,
      poster: {
        src: `/video/tools/caldav-tasks-web/poster.webp`,
        srcset:
          `/video/tools/caldav-tasks-web/poster-640.webp 640w, /video/tools/caldav-tasks-web/poster.webp 1280w`,
        alt:
          `The Today view of caldav-tasks-web on Tuesday, 17 November 2026: the Add a task box above two flagged overdue tasks, Fix the gate in Home and Call the plumber in Errands.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT46S`, uploadDate: `2026-11-20` },
    },
  },
  zond: {
    name: `zond`,
    job: `internal health probe bridge for services behind SSO proxies`,
    status: `in-use`,
    repoUrl: `https://github.com/spy4x/zond`,
    ciUrl: `${PIPELINES}/5`,
    media: clip(`zond`, `zond: add services, start it, ask which ones are up`),
    pageTitle: `zond: health probe bridge for services behind SSO`,
    summary:
      `Internal health probe bridge for services behind SSO proxies. Originally Deno+TS, rewritten to Go as a single 10 MB distroless binary. Sits beside the containers on the same Docker network and probes them directly, so Gatus and other monitoring tools that lack SSO support can still check services behind Authelia. Sending exact Accept: application/json (v1.2.0, built from source until GHCR is updated) returns JSON with each target's probe latency (latency_ms).`,
    repo: `spy4x/zond`,
    programmingLanguage: `Go`,
    runtime: `Go, as a single distroless binary`,
    deployable: true,
    appCategory: `DeveloperApplication`,
    headline:
      `Health checks for self-hosted services behind an SSO proxy, without a monitoring login.`,
    lede:
      `Your monitor asks https://zond.example.com/health/metube. zond, running on the same Docker network as metube, sends metube a plain HTTP GET and answers 200 ok or 503 unreachable.`,
    useIf: [
      `An SSO proxy stands between your monitor and your self-hosted services.`,
    ],
    dontUseIf: [
      `Your monitor already runs inside that network, or you need metrics or content checks.`,
    ],
    clip: {
      title: `zond: add services, start it, ask which ones are up`,
      caption:
        `58\u00a0s, with captions and music: add ollama and grafana to zond.yml, start zond, ask it about metube, then about the stopped grafana, which answers 503 unreachable, and last /health about every service at once.`,
      poster: {
        src: `/video/tools/zond/poster.webp`,
        srcset: `/video/tools/zond/poster-640.webp 640w, /video/tools/zond/poster.webp 1280w`,
        alt:
          `A terminal in ~/stack showing zond.yml: port 8080 and one target, metube at http://hl-metube:8081/.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT58S`, uploadDate: `2026-10-22` },
    },
  },
  "ts-libs": {
    name: `ts-libs`,
    pageTitle: `ts-libs: TypeScript libraries for servers and browsers`,
    job: `TypeScript libraries for servers and browsers`,
    summary:
      `Thirteen TypeScript packages for servers and browsers. Install just the part you need, from sign-in and SMTP to bank statement imports and full-text search.`,
    headline: `Small TypeScript libraries on web standards, for the server and the browser.`,
    lede:
      `Pick one of thirteen packages to validate a form, search a site, read a bank statement or handle sign-in. Each has its own install command and example.`,
    kind: `library`,
    status: `ready`,
    catalogSlug: `zero-to-production-saas-mvp`,
    proof:
      `Seed, my SaaS starter, imports ten of these packages; mig, my meeting scheduler, seven; and this site seven.`,
    repo: `spy4x/ts-libs`,
    registry: `JSR`,
    registryUrl: `https://jsr.io/@spy4x`,
    version: `1.174.0`,
    install: `deno add jsr:@spy4x/server@1.174.0`,
    latestFrom: `https://jsr.io/@spy4x/server/meta.json`,
    runtime: `Deno tests cover all packages. Node and Bun run a subset of the tests.`,
    ciUrl: `${PIPELINES}/10`,
    useIf: [
      `You build on Deno or ship a browser bundle and want small, typed primitives without a framework.`,
    ],
    dontUseIf: [
      `You need every package tested on Node.js or Bun or UI components (those live in preact-components).`,
    ],
    works: [
      `Every package is tested on Deno.`,
      `Bank statements, CalDAV, search, time and validation also run in browser bundles. The library does not test them in browsers.`,
    ],
    notYet: [`Full test coverage across Node.js and Bun.`],
    media: clip(`ts-libs`, `ts-libs: time zones, money and form input`),
    clip: {
      title: `ts-libs: time zones, money and form input`,
      caption:
        `52\u00a0s, with captions and music: three packages run for real, with one meeting shown in each person's own time zone, money kept in whole cents with each currency's decimals, and what a user typed checked against a schema, with one plain message per field.`,
      poster: {
        src: `/video/tools/ts-libs/poster.webp`,
        srcset: `/video/tools/ts-libs/poster-640.webp 640w, /video/tools/ts-libs/poster.webp 1280w`,
        alt:
          `A terminal on part 1/3, @spy4x/time, Dates and time zones: time.ts prints one call on Thursday, 5 November 2026 at 10:00 in New York, 16:00 in Berlin and 23:00 in Singapore.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT52S`, uploadDate: `2026-10-22` },
    },
    fits: [
      {
        text: `preact-components imports @spy4x/platform, @spy4x/time and @spy4x/validation.`,
        href: `/tools/preact-components`,
      },
      {
        text: `preact-components publishes under the same @spy4x scope on JSR, as @spy4x/preact-*.`,
        href: `/tools/preact-components`,
      },
      {
        text: `This site runs its env-file encryption on @spy4x/server.`,
        href: `https://github.com/spy4x/antonshubin.com`,
      },
      {
        text:
          `Seed, my SaaS starter, imports @spy4x/validation, @spy4x/platform and @spy4x/server.`,
        href: `https://github.com/spy4x/seed/blob/main/deno.jsonc`,
      },
    ],
  },
  "preact-components": {
    name: `preact-components`,
    pageTitle: `preact-components: Preact and Tailwind UI components`,
    job: `server-rendered Preact and Tailwind components`,
    summary:
      `A Preact port of Eirene's design system: twelve packages for building and testing Preact apps. The components render on the server and hydrate in the browser. Try them in the live guide.`,
    kind: `component-library`,
    status: `beta`,
    catalogSlug: `zero-to-production-saas-mvp`,
    repo: `spy4x/preact-components`,
    registry: `JSR`,
    registryUrl: `https://jsr.io/@spy4x`,
    version: `19.5.0`,
    install: `deno add jsr:@spy4x/preact-ui@19.5.0`,
    runtime:
      `Standard ES modules that render on the server and hydrate in the browser; tested on Deno`,
    proof: `Every component runs in the live UI guide, with its code beside it.`,
    proofLinks: [
      { label: `Open the live UI guide`, href: `https://ui.antonshubin.com` },
    ],
    headline:
      `Server-rendered Preact and Tailwind components, with a live guide that runs every one.`,
    lede:
      `Start with @spy4x/preact-ui for buttons, tables and forms. Add charts, routing or browser layout checks from separate packages.`,
    clip: {
      title: `A tour of the preact-components live guide`,
      caption:
        `1\u00a0min, with captions and music: the live guide, with Orbit, a dashboard built only from the library, a filter on its table, light and dark, the accent colour, / to search, arrow keys between tabs, and a component's code to copy.`,
      poster: {
        src: `/video/tools/preact-components/poster.webp`,
        srcset:
          `/video/tools/preact-components/poster-640.webp 640w, /video/tools/preact-components/poster.webp 1280w`,
        alt:
          `The live UI guide's overview in dark with the purple accent, at version 9.0.0: the headline Preact components that render on the server and work from the keyboard, with the Browse components and Star on GitHub buttons.`,
        width: 1280,
        height: 800,
      },
      video: { duration: `PT1M`, uploadDate: `2026-10-22` },
    },
    live: { label: `Open the live UI guide`, href: `https://ui.antonshubin.com` },
    packages: [
      `@spy4x/preact-cn`,
      `@spy4x/preact-icons`,
      `@spy4x/preact-signals`,
      `@spy4x/preact-theme`,
      `@spy4x/preact-charts`,
      `@spy4x/preact-system`,
      `@spy4x/preact-ui`,
      `@spy4x/preact-crud`,
      `@spy4x/preact-map`,
      `@spy4x/preact-ui-guide`,
      `@spy4x/preact-server`,
      `@spy4x/preact-playwright`,
    ],
    useIf: [
      `You build a Preact app with Tailwind and want components that render on the server and hydrate in the browser.`,
      `You want charts rendered as SVG on the server.`,
      `You want to see every component running, with its code, in a live guide before you pick it.`,
    ],
    dontUseIf: [
      `Your app is React: these are Preact components.`,
      `You need components checked with a screen reader: none has been run against them yet.`,
      `You do not use Tailwind: every component renders Tailwind classes.`,
    ],
    credit: {
      text: `The design system, the component styling and the original markup are by Eirene.`,
      links: [
        { label: `Eirene on GitHub`, href: `https://github.com/Eirene` },
        { label: `isorokina.com`, href: `https://isorokina.com/` },
      ],
    },
    ciUrl: `${PIPELINES}/9`,
    media: clip(`preact-components`, `A tour of the preact-components live guide`),
  },
  dotfiles: {
    name: `My AI agent workflow`,
    job: `How I check the code AI agents write and limit what they spend`,
    status: `in-use`,
    pageTitle: `My AI agent workflow`,
    summary: `How I check the code AI agents write and limit what they spend.`,
    kind: `workflow`,
  },
  "air-quality-sensor": {
    name: `Air Quality Sensor`,
    job: `DIY ESP32-based air quality monitoring system`,
    status: `archived`,
    pageTitle: `Air Quality Sensor: DIY ESP32 air quality monitor`,
    summary:
      `DIY ESP32-based air quality monitoring system measuring PM1.0, PM2.5, PM10 particles, CO2, temperature, and humidity. Integrates with Home Assistant for smart home automation and real-time alerts.`,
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
      `A cloud tool to organise things to read/watch later. Priorities, tags, statuses and other fancy stuff. Web, Desktop & Mobile app, Google Chrome extension.`,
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
    title: `Products`,
    slugs: [`pursekin`, `issuemill`],
  },
  {
    id: `self-hosted`,
    title: `Self-hosted tools`,
    slugs: [`caldav-mcp`, `mig`, `rostok`, `oko`, `caldav-tasks-web`, `zond`],
  },
  {
    id: `libraries`,
    title: `Libraries`,
    slugs: [`ts-libs`, `preact-components`],
  },
  {
    id: `clis`,
    title: `Small CLIs`,
    rows: [
      {
        slug: `clis`,
        name: `clis`,
        status: `in-use`,
        repoUrl: `https://github.com/spy4x/clis`,
        note: `AI agents can run the email, calendar, tasks and telegram commands in a shell.`,
      },
    ],
  },
  {
    id: `workflow`,
    title: `Workflow`,
    slugs: [`dotfiles`],
  },
] as const

/** Behind the closed `Archived` disclosure at the end. */
export const ARCHIVE = [`air-quality-sensor`, `toread-today`] as const
