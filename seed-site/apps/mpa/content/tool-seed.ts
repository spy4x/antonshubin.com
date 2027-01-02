import { PROOF } from "./home.ts"

/** What only the `/tools/seed` page shows, kept apart to hold `tools.ts` under the line limit. */
export const SEED_PAGE = {
  kind: `starter`,
  summary:
    `Seed is my MIT-licensed SaaS starter. It includes an API, an offline web app, a public site, a worker and an admin panel. I drew on my experience shipping ${PROOF.projects} projects. I use Seed in production for Pursekin. Seed itself is at the release candidate stage.`,
  deployable: true,
  appCategory: `DeveloperApplication`,
  catalogSlug: `zero-to-production-saas-mvp`,
  repo: `spy4x/seed`,
  runtime: `Deno, Node.js or Bun for servers. Deno 2 for tasks and tests.`,
  programmingLanguage: `TypeScript`,
  pageTitle: `Seed, my open-source SaaS starter`,
  website: `https://seedsaas.com`,
  clip: {
    title: `Seed, from cloning the repository to the app and the admin panel`,
    caption:
      `57\u00a0s, with captions and music: clone Seed, write the env file with one command, start every service, write a note the whole team can read, then find a teammate in the admin panel on its own host.`,
    poster: {
      src: `/video/tools/seed/poster.webp`,
      srcset: `/video/tools/seed/poster-640.webp 640w, /video/tools/seed/poster.webp 1280w`,
      alt:
        `Seed's web app in the dark theme: the Notes page of the group Product team, with its search, tag and author filters above notes such as Weekly product sync, Ideas for the referral program and Customer interview: Acme Corp, tagged bug and idea.`,
      width: 1280,
      height: 800,
    },
    video: { duration: `PT57S`, uploadDate: `2026-12-15` },
  },
  features: [
    {
      title: `Teams from the first sign-up`,
      text:
        `Every account gets a group at sign-up. Members, roles, invitations and ownership transfer work the same in every group.`,
      size: `third`,
      shot: {
        src: `/img/tools/seed/members-352.webp`,
        alt:
          `A group's member list: Ada Lovelace (you), Grace Hopper and Linus Torvalds, each with an e-mail address and when they were last seen.`,
        width: 352,
        height: 332,
      },
    },
    {
      title: `Realtime by default`,
      text: `People in a group see each other's changes live, over a WebSocket.`,
      size: `wide`,
      shot: {
        src: `/img/tools/seed/realtime-pair-1296.webp`,
        srcset:
          `/img/tools/seed/realtime-pair-648.webp 648w, /img/tools/seed/realtime-pair-1296.webp 1296w`,
        alt:
          `Two phones side by side: on the left a note is edited and its title changed to Q4 roadmap: onboarding, billing and invoices; on the right the notes list of the same group shows that note at the top, updated a moment ago.`,
        width: 1296,
        height: 800,
      },
      phoneShot: {
        src: `/img/tools/seed/realtime-a-640.webp`,
        alt:
          `A note open for editing on a phone: its title, its text, the tags Design and Roadmap chosen, and a Save note button.`,
        width: 640,
        height: 800,
      },
    },
    {
      title: `Works offline`,
      text:
        `The app keeps the last notes and groups on the device and queues note writes. A stale write shows as a conflict for the person to settle.`,
      size: `wide`,
      shot: {
        src: `/img/tools/seed/conflict-802.webp`,
        alt:
          `A note edited offline meets a newer version: the card '1 change needs your choice' shows Your version beside Server's version, with Keep mine and Use the server's buttons above the notes list.`,
        width: 802,
        height: 369,
      },
      phoneShot: {
        src: `/img/tools/seed/conflict-phone-386.webp`,
        alt:
          `A note edited offline meets a newer version: the card shows Your version of the note, with Keep mine and Use the server's buttons.`,
        width: 386,
        height: 250,
      },
    },
    {
      title: `Billing per member`,
      text:
        `Stripe subscriptions follow the group's member count. The sample store sells credits as a one-time purchase. You can also configure a lifetime plan.`,
      size: `third`,
      shot: {
        src: `/img/tools/seed/plan-382.webp`,
        alt:
          `A group's plan card: Pro, 36 euros a month, renewing on 4 November 2026, a Manage billing button, and the line: 4 members at 9 euros each a month, the owner included.`,
        width: 382,
        height: 330,
      },
    },
    {
      title: `Sign-in done properly`,
      text:
        `People can start with a guest account or sign in with passkeys, email codes, a password, Google or GitHub. An authenticator app adds a second factor.`,
      size: `half`,
      shot: {
        src: `/img/tools/seed/security-462.webp`,
        alt:
          `The profile's security settings: two-factor sign-in turned on with a code from an authenticator app, and the account's sign-in methods with its password.`,
        width: 462,
        height: 290,
      },
    },
    {
      title: `An admin area`,
      text:
        `It runs on a host of its own. Operators find a person, see their sessions, groups and audit trail, and can block them.`,
      size: `half`,
      shot: {
        src: `/img/tools/seed/users-647.webp`,
        alt:
          `The admin app's table of four people, each with a role (Viewer or Administrator) and the status Active.`,
        width: 647,
        height: 395,
      },
      phoneShot: {
        src: `/img/tools/seed/users-phone-352.webp`,
        alt: `The admin app's list of four people with their names and e-mail addresses.`,
        width: 352,
        height: 395,
      },
    },
  ],
  works: [
    `Sign-up and session management`,
    `Groups with members, roles, invitations and ownership transfer`,
    `Billing per member`,
    `Notes with file attachments`,
    `An MCP endpoint for AI assistants to work with notes using OAuth or a personal API token`,
    `Nine languages across the app, admin panel, website and emails`,
    `In-app notifications, web push and Telegram`,
    `The outbox worker`,
    `The admin app`,
    `The public website`,
    `The SPA, which works offline`,
  ],
  useIf: [
    `You are starting a SaaS where people share data in groups.`,
    `You want to own the server and the code.`,
  ],
  dontUseIf: [
    `You need a finished product today.`,
    `You want a framework that updates under you: Seed is a starter you change.`,
    `You deploy to serverless functions rather than a server you run.`,
  ],
  posts: [
    {
      label: `Seed: the SaaS starter I distilled from 80+ projects, and how I over-engineered v1`,
      href: `/blog/seed-saas-starter`,
    },
    {
      label:
        `What your SaaS needs before its first feature, and why you shouldn't pay for it twice`,
      href: `/blog/saas-boilerplate-for-your-mvp`,
    },
    {
      label: `Deno's development is ending, so I moved my SaaS starter to Node and Bun`,
      href: `/blog/migrate-from-deno-to-node-and-bun`,
    },
    {
      label: `I tested Trail-code on my Claude Code agents. They ignored the map.`,
      href: `/blog/trail-code-claude-code-test`,
    },
    {
      label: `My app's tab kept jumping to the front: passkey autofill and Bitwarden`,
      href: `/blog/passkey-autofill-bitwarden-tab-focus`,
    },
    {
      label: `One editor per entity: why Add and Edit share one screen`,
      href: `/blog/one-editor-per-entity`,
    },
    {
      label: `How to preserve unsaved edits after a failed reload`,
      href: `/blog/preserve-unsaved-edits`,
    },
  ],
} as const
