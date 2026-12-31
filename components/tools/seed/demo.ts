// Seed's live demo (#455): its hosts and where each "try it" link goes. The
// guest access and nightly reset are described in spy4x/seed's docs/demo.md.

/** The demo's SPA, where a visitor can start as a guest. */
export const DEMO_APP = "https://app.seedsaas.com"

/** One link from a "What you get" card into the demo. */
export interface TryLink {
  label: string
  href: string
  /** The `outbound` event's `to`. */
  to: "demo-app"
}

/**
 * The "try it" link of each "What you get" card, by the feature's title.
 * Billing per member has none: the demo's billing is unconfirmed. The admin
 * area shows {@link ADMIN_VIDEO} instead (#521).
 */
export const TRY_LINKS: Readonly<Record<string, TryLink>> = {
  "Teams from the first sign-up": {
    label: "Try it in the demo",
    href: DEMO_APP,
    to: "demo-app",
  },
  "Realtime by default": {
    label: "Try it: open the demo in two windows",
    href: DEMO_APP,
    to: "demo-app",
  },
  "Works offline": {
    label: "Try it: open the demo, then go offline",
    href: DEMO_APP,
    to: "demo-app",
  },
  "Sign-in done properly": {
    label: "Open the sign-in screen",
    href: DEMO_APP,
    to: "demo-app",
  },
}

/** The demo note under "See it running", from spy4x/seed's docs/demo.md. */
export const DEMO_NOTE =
  "Try the sample data as a guest. The public admin panel shows other visitors your IP address and any email address you sign up with. The demo resets every night at midnight Pacific time."

/**
 * Seed's admin panel video, pulled from spy4x/seed (`lib/video-sources.ts`)
 * into `/video/tools/seed/`. It replaces the admin panel link (#521).
 */
export const ADMIN_VIDEO = {
  title: "Seed's admin panel",
  caption:
    "What an operator sees: the last 30 days at a glance, anyone found by name with their sessions and history, actions that ask first, who pays and every refund, the newsletter, the blog, background jobs, and the health of every service. Sample data, 54\u00a0s, with captions and music.",
  sources: [
    { src: "/video/tools/seed/admin-panel.webm", type: "video/webm" },
    { src: "/video/tools/seed/admin-panel.mp4", type: "video/mp4" },
  ],
  // Seed's own poster for this video: the Dashboard the clip opens on.
  poster: {
    src: "/video/tools/seed/admin-panel-poster-1920.webp",
    width: 1920,
    height: 1200,
  },
}
