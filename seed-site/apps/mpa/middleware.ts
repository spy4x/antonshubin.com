import type { MpaConfig } from "./config.ts"
import { type Api, createApi } from "./api.ts"
import { renderErrorPage } from "./error-page.tsx"
import { DEFAULT_LANGUAGE, pathLanguage, segmentLanguage } from "./languages.ts"
import { createNewsletterStatus } from "./newsletter.ts"
import { BLOG_PATH } from "./blog.ts"
import { BOOK_PATH } from "./content/book.ts"
import { createToolsLive } from "./content/tools-live.ts"
import { SEARCH_PAGE_PATH } from "./search-paths.ts"
import { define, type State } from "./utils.ts"
import { HttpError, type ServeInfo, staticFiles } from "@spy4x/preact-server"
import { FORM_ACTIONS } from "@ui/progressive.tsx"
import { HTTPException } from "hono/http-exception"
import { createSameOriginCheck } from "@spy4x/server/http/same-origin"
import { securityHeaderList, withSecurityHeaders } from "@spy4x/server/http/security-headers"
import { TURNSTILE_ORIGIN } from "@spy4x/server/http/turnstile"

const YOUTUBE_FRAME_ORIGIN = `https://www.youtube-nocookie.com`

/** The pages that play a YouTube video in place, so their policy allows its frame. */
const VIDEO_PAGES = [`/`, `/work/foodrazor`]

/** The old website's posts that embed a YouTube video: their pictures and the player's frame. */
export const VIDEO_POSTS = [
  `/blog/how-chatgpt-can-help-you-design-system-architecture`,
  `/blog/the-importance-of-code-formatting-with-prettier`,
]

/**
 * The old website's posts with a chart of `@spy4x/preact-charts` 19.5.0, which places its marks
 * with `style` attributes. Delete this with the move to the release that draws them without.
 */
export const CHART_POSTS = [
  `/blog/neon-hydrogen-carbon-fable-agent-costs`,
  `/blog/opus-5-5-vs-sonnet-5-agent-costs`,
  `/blog/trail-code-claude-code-test`,
]

/**
 * The pages that load the booking calendar in place, so their policy allows its frame. The home
 * page shows it once a brief is sent.
 */
const SCHEDULER_PAGES = [`/`, BOOK_PATH, `/tools/mig`]

/**
 * The header set `securityHeaders` of `@spy4x/server` sends; the helper itself is Hono middleware
 * and the MPA's server is not Hono. A page here loads one stylesheet from its own origin and no
 * font, so the policy is the library's strictest: everything from `'self'` only, no plugins and no
 * framing, images aside (below). Its `Referrer-Policy` gives way to {@link referrerPolicy}'s.
 *
 * Every form posts to the MPA itself and redirects within it, so `form-action` stays `'self'`. With
 * analytics on, the Umami origin is allowed in `script-src` (its tracker) and `connect-src` (the
 * events it sends), and nowhere else. With the bot check on (docs/bot-check.md), Cloudflare's origin
 * is allowed in `script-src` (Turnstile's script) and `frame-src` (its widget); framing the site
 * itself stays forbidden.
 *
 * With `postImages`, `img-src` also allows any `https:` image: a blog post's cover and the images
 * in its body are `https:` addresses wherever the operator keeps them. Only operators write posts,
 * and an image runs no code. Only the blog's list and post pages get it ({@link isBlogPage});
 * every other page keeps `img-src 'self' data:`.
 *
 * With `embeddable`, another origin may embed the response (`Cross-Origin-Resource-Policy:
 * cross-origin`), such as a feed reader that shows the images of the RSS feed.
 *
 * With `videoFrame`, `frame-src` also allows YouTube's privacy-enhanced player, which the home
 * page's video, and the FoodRazor case page's, open in place on a click. Only those two pages get
 * it ({@link VIDEO_PAGES}).
 *
 * With `schedulerFrame`, `frame-src` also allows that origin, the booking calendar's. Only the
 * home page, `/book` and `/tools/mig` get it, and only while `SCHEDULE_URL` is set.
 *
 * With `styleAttributes`, an element's `style` attribute applies ({@link CHART_POSTS}); a `<style>`
 * block and another origin's stylesheet stay refused.
 */
async function securityHeaderSet(
  config: MpaConfig,
  { postImages, videoFrame, schedulerFrame, styleAttributes, embeddable = false }: {
    postImages: boolean
    videoFrame: boolean
    schedulerFrame?: string
    styleAttributes?: boolean
    embeddable?: boolean
  },
): Promise<[string, string][]> {
  const umami = config.analytics?.origin
  // Vite's dev server injects the styles it hot-reloads and talks to the page over a WebSocket.
  const dev: boolean = import.meta.env?.DEV ?? false
  const botCheck = config.botCheckSiteKey ? [TURNSTILE_ORIGIN] : []
  const scriptSrc = [...(umami ? [umami] : []), ...botCheck]
  const frameSrc = [
    ...botCheck,
    ...(videoFrame ? [YOUTUBE_FRAME_ORIGIN] : []),
    ...(schedulerFrame ? [schedulerFrame] : []),
  ]
  return await securityHeaderList({
    ...(embeddable ? { crossOriginResourcePolicy: `cross-origin` as const } : {}),
    extraSources: {
      ...(postImages ? { imgSrc: [`https:`] } : {}),
      ...(scriptSrc.length ? { scriptSrc } : {}),
      ...(frameSrc.length ? { frameSrc } : {}),
      ...(styleAttributes ? { styleSrcAttr: [`'unsafe-inline'`] } : {}),
      ...(umami ? { connectSrc: [umami] } : {}),
      ...(dev
        ? { styleSrc: [`'unsafe-inline'`], connectSrc: [...(umami ? [umami] : []), `ws:`] }
        : {}),
    },
  })
}

/**
 * Whether `pathname` is the blog's list or under `/blog/` in any language: a page that shows
 * posts' images.
 */
export function isBlogPage(pathname: string): boolean {
  const { path } = pathLanguage(pathname)
  return path === BLOG_PATH || path.startsWith(`${BLOG_PATH}/`)
}

/**
 * The `Referrer-Policy` of the answer to `url`. Another site learns which site its visitor came
 * from, never which page; YouTube refuses an embed that carries no referrer (error 153). The
 * search page's address holds what the visitor typed, so no request made from that page carries it,
 * not even one to this site.
 * A mailed link's page sends nothing at all, nor does any other address with a `token`, such as
 * that link mistyped. A page counts in any language, served or not, trailing slash or none.
 */
function referrerPolicy(url: URL): string {
  const path = url.pathname.replace(/\/+$/, ``)
  const isPage = (page: string) => path === page || path.replace(/^\/[^/]+/, ``) === page
  if (
    isPage(FORM_ACTIONS.subscribeConfirm) || isPage(FORM_ACTIONS.unsubscribe) ||
    url.searchParams.has(`token`)
  ) return `no-referrer`
  return isPage(SEARCH_PAGE_PATH) ? `strict-origin` : `strict-origin-when-cross-origin`
}

/**
 * Puts the security headers on every response: pages, static files, redirects, refusals and the
 * answer to an error a route throws. It goes first in the app, before the static files. The page
 * has no inline script: its islands wake from a script file (`@spy4x/preact-server`), so `'self'`
 * covers it.
 */
export async function securityHeadersMiddleware(config: MpaConfig) {
  const site = await securityHeaderSet(config, { postImages: false, videoFrame: false })
  const posts = await securityHeaderSet(config, { postImages: true, videoFrame: false })
  const schedulerFrame = config.scheduleUrl && new URL(config.scheduleUrl).origin
  const home = await securityHeaderSet(config, {
    postImages: false,
    videoFrame: true,
    schedulerFrame,
  })
  const video = await securityHeaderSet(config, { postImages: false, videoFrame: true })
  const videoPost = await securityHeaderSet(config, { postImages: true, videoFrame: true })
  const chartPost = await securityHeaderSet(config, {
    postImages: true,
    videoFrame: false,
    styleAttributes: true,
  })
  const book = await securityHeaderSet(config, {
    postImages: false,
    videoFrame: false,
    schedulerFrame,
  })
  const images = await securityHeaderSet(config, {
    postImages: false,
    videoFrame: false,
    embeddable: true,
  })
  return define.middleware(async (ctx) => {
    const { path } = pathLanguage(ctx.url.pathname)
    const playsVideo = VIDEO_PAGES.includes(path)
    const showsCalendar = SCHEDULER_PAGES.includes(path)
    const set = VIDEO_POSTS.includes(path)
      ? videoPost
      : CHART_POSTS.includes(path)
      ? chartPost
      : isBlogPage(ctx.url.pathname)
      ? posts
      : playsVideo && showsCalendar
      ? home
      : playsVideo
      ? video
      : showsCalendar
      ? book
      : site
    let response: Response
    try {
      response = await ctx.next()
    } catch (error) {
      response = errorResponse(error)
    }
    const image = response.headers.get(`content-type`)?.toLowerCase().startsWith(`image/`)
    return withSecurityHeaders(response, [
      ...(image ? images : set),
      [`Referrer-Policy`, referrerPolicy(ctx.url)],
    ])
  })
}

/**
 * Runs around every page and action:
 *
 * 1. refuses a post from another site with 403 before anything else runs: the API's own rule
 *    (`Sec-Fetch-Site: same-origin`, and `Origin` equal to `webAppOrigin` or `null`), without its
 *    session cookie check, since the MPA has no session. Only the unsubscribe page also takes a
 *    post with neither header, a mail client's one-click, which its signed token vouches for;
 * 2. gives the route an API client bound to this request, which presents an MPA on its own domain
 *    to the API as the API's origin once step 1 has passed;
 * 3. tells the route its language, from the address alone (`pathLanguage`), and whether the
 *    newsletter is on, as `newsletter()` says. It is required, so a
 *    caller cannot leave the status out by accident: the website starts through
 *    {@link newsletterPageMiddleware}, whether the notes are on (`config.notes`, missing counts as
 *    on), and where analytics go, if anywhere. A browser's `GET` of a page while the newsletter is
 *    on also gets a fresh form ticket from the API (`State.formTicket`), none when the call fails;
 * 4. answers a form it cannot read with the status `readFormBody` names (413, 408 or 400);
 * 5. answers any other error, the 404 of an unknown address included, with the error page inside
 *    the site's frame (`error-page.tsx`);
 * 6. lets a browser keep a page but ask again before showing it (`no-cache`, which leaves the
 *    back/forward cache working), and keeps every newsletter answer out of all caches
 *    (`no-store`), since the newsletter pages carry a token in their address.
 *
 * Between steps 1 and 2, a `GET` or `HEAD` of an address that ends in a slash answers 301 to the
 * same address without it, query kept (`/de/privacy/` → `/de/privacy`). A renamed tool's old address
 * (`/tools/financy`, `/tools/ringmaster`, `/tools/template`), with or without the slash, answers
 * 301 to its new one.
 * A missing page under `/tools/` is never kept in a cache.
 *
 * Framing is forbidden by {@link securityHeadersMiddleware}, which runs before this one.
 */
export function pageMiddleware(
  config: MpaConfig,
  fetch: typeof globalThis.fetch,
  newsletter: () => boolean,
) {
  const live = createToolsLive({ enabled: config.toolsLiveRefresh === true, fetch })
  const crossSiteRefusal = createSameOriginCheck({
    expectedOrigin: config.webAppOrigin,
    requireSessionCookie: false,
  })
  const oneClickRefusal = createSameOriginCheck({
    expectedOrigin: config.webAppOrigin,
    requireSessionCookie: false,
    allowHeaderless: true,
  })
  return define.middleware(async (ctx) => {
    const isUnsubscribe = pathLanguage(ctx.url.pathname).path === FORM_ACTIONS.unsubscribe
    if ((isUnsubscribe ? oneClickRefusal : crossSiteRefusal)(ctx.req)) {
      return withPageHeaders(
        new Response("Cross-site request refused", { status: 403 }),
        ctx.url.pathname,
      )
    }
    const { pathname, search } = ctx.url
    // A tool's old name, ahead of the trailing slash rule so both forms take one hop.
    const renamed = /^\/tools\/(financy|ringmaster|template)\/?$/.exec(pathname)?.[1]
    if (renamed && READS.includes(ctx.req.method)) {
      const now = { financy: `pursekin`, ringmaster: `issuemill`, template: `seed` }[renamed]
      return withPageHeaders(ctx.redirect(`/tools/${now}${search}`, 301), pathname)
    }
    if (pathname.endsWith(`/`) && pathname !== `/` && READS.includes(ctx.req.method)) {
      // `ctx.url` and `ctx.redirect` both collapse repeated slashes, so `//evil.com/` stays here.
      return withPageHeaders(
        ctx.redirect(`${pathname.replace(/\/+$/, ``) || `/`}${search}`, 301),
        pathname,
      )
    }
    ctx.state.language = pathLanguage(pathname).language
    ctx.state.webAppOrigin = config.webAppOrigin
    ctx.state.spaOrigin = config.apiOrigin
    ctx.state.demoOrigin = config.demoOrigin
    ctx.state.scheduleUrl = config.scheduleUrl
    ctx.state.toolsLive = live.get
    ctx.state.api = createApi({
      apiUrl: config.apiUrl,
      request: ctx.req,
      remoteAddress: remoteAddress(ctx.info),
      origins: config.webAppOrigin === config.apiOrigin
        ? undefined
        : { page: config.webAppOrigin, api: config.apiOrigin },
      fetch,
    })
    ctx.state.newsletter = newsletter()
    if (ctx.state.newsletter && isPageView(ctx.req)) {
      ctx.state.formTicket = await formTicket(ctx.state.api)
    }
    ctx.state.analytics = config.analytics
    ctx.state.botCheckSiteKey = config.botCheckSiteKey
    let response: Response
    try {
      response = await ctx.next()
    } catch (error) {
      response = error instanceof HTTPException
        ? new Response(error.message, { status: error.status })
        : await renderErrorPage(ctx, error)
    }
    return withPageHeaders(response, ctx.url.pathname)
  })
}

/**
 * The last resort, in plain text: the answer to an error {@link pageMiddleware} did not turn into
 * the error page, because it came from a static file or from rendering that page. It is what the
 * website's server answers to an error that leaves every middleware (`@spy4x/preact-server`); that
 * answer would leave without the security headers.
 */
function errorResponse(error: unknown): Response {
  if (error instanceof HttpError && error.status < 500) {
    return new Response(error.message, { status: error.status })
  }
  console.error(error)
  const status = error instanceof HttpError ? error.status : 500
  return new Response("Internal server error", { status })
}

function remoteAddress(info: ServeInfo): string {
  const address = info.remoteAddr
  return address.transport === "tcp" || address.transport === "udp" ? address.hostname : ""
}

/** The methods a trailing slash is redirected for: a 301 would turn a `POST` into a `GET`. */
const READS = [`GET`, `HEAD`]

/** The newsletter's pages, and the old site's addresses for its two forms and its oldest links. */
const NEWSLETTER_PATHS: string[] = [
  ...Object.values(FORM_ACTIONS),
  `/api/lead`,
  `/api/subscribe`,
  `/api/unsubscribe`,
]

/** A browser opening a page, the only request whose newsletter forms need a ticket. */
function isPageView(request: Request): boolean {
  return request.method === `GET` && (request.headers.get(`accept`) ?? ``).includes(`text/html`)
}

/** A fresh form ticket from the API, or `undefined` when it gives none: the form then posts none. */
async function formTicket(api: Api): Promise<string | undefined> {
  const answer = await api.call(`GET`, `/api/subscribers/ticket`)
  const ticket = answer.status === 200 && (answer.body as { ticket?: unknown } | null)?.ticket
  return typeof ticket === `string` ? ticket : undefined
}

function withPageHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers)
  // A removed or unknown tool page must not be kept, so search engines drop it.
  const missingTool = pathname.startsWith(`/tools/`) && response.status === 404
  if (pathname === `/tools` || pathname.startsWith(`/tools/`)) {
    const link = headers.get("link")
    if (link) {
      const kept = link.split(/,\s*(?=<)/).filter((entry) => !/rel="?modulepreload"?/i.test(entry))
      if (kept.length) headers.set("link", kept.join(", "))
      else headers.delete("link")
    }
  }
  if (
    missingTool ||
    NEWSLETTER_PATHS.includes(pathLanguage(pathname.replace(/\/+$/, ``) || `/`).path)
  ) {
    headers.set("cache-control", "no-store")
  } else if (
    !headers.has("cache-control") && headers.get("content-type")?.startsWith("text/html")
  ) {
    headers.set("cache-control", "no-cache")
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

/**
 * Guards the language segment of every page's address (`routes/[[lang]]/_middleware.ts`), before
 * the page or anything else reads it: no segment or a served language goes on, the default
 * language's own prefix answers 301 to the same page without it (`/en/privacy` → `/privacy`, query
 * kept), and anything else is the 404 page.
 */
export const languageMiddleware = define.middleware((ctx) => {
  // The router hands an address without the segment an empty one. An empty segment in the address
  // itself never arrives: the server collapses `//privacy` to `/privacy` before it routes.
  const asked = segmentLanguage(ctx.params.lang || undefined)
  if (asked.kind === `missing`) throw new HttpError(404)
  if (asked.kind === `redirect`) {
    const path = ctx.url.pathname.slice(`/${DEFAULT_LANGUAGE}`.length) || `/`
    return new Response(null, { status: 301, headers: { location: `${path}${ctx.url.search}` } })
  }
  return ctx.next()
})

/** What `staticFiles` sends with a static file whose address carries no build id. */
const NO_STORE = "no-cache, no-store, max-age=0, must-revalidate"

/** How long a browser keeps a static file whose address carries no build id: one hour. */
export const UNVERSIONED_FILE_CACHE = "public, max-age=3600"

/**
 * The server's `staticFiles` (`@spy4x/preact-server`), with a shorter rule for files whose address
 * carries no build id.
 *
 * `staticFiles` sends a file as immutable for a year when its address carries the build id
 * (`?__v=`, which the renderer adds to every `<img>`, the Open Graph image and,
 * at build time, the stylesheet's fonts) or a hashed name (`/assets/`). Any other file, such as the
 * favicon, it sends as never to be stored, so every page view downloads it again. Such a file can
 * change in the next deploy under the same address, so it must not be immutable: a browser keeps it for {@link UNVERSIONED_FILE_CACHE} and
 * then revalidates it with its ETag. In development Vite serves the files and this rule does not
 * apply.
 */
export function staticFilesMiddleware() {
  const serve = staticFiles<State>()
  return define.middleware(async (ctx) => {
    const response = await serve(ctx)
    if (response.headers.get("cache-control") === NO_STORE) {
      response.headers.set("cache-control", UNVERSIONED_FILE_CACHE)
    }
    return response
  })
}

/**
 * Answers `GET /<key>.txt` with the site's IndexNow key as plain text, which is how IndexNow checks
 * that the worker's pings come from this site (docs/blog.md). Without a key it passes every
 * request on, so the address is a 404 like any other.
 */
export function indexNowKeyMiddleware(config: Pick<MpaConfig, "indexNowKey">) {
  const key = config.indexNowKey
  return define.middleware((ctx) => {
    if (!key || ctx.url.pathname !== `/${key}.txt` || !["GET", "HEAD"].includes(ctx.req.method)) {
      return ctx.next()
    }
    return new Response(ctx.req.method === "HEAD" ? null : key, {
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  })
}

/**
 * `pageMiddleware` wired to the API's own word on the newsletter, as the website runs it. The API
 * is asked once here, before the first page, so that page already knows; after that, see
 * `NewsletterStatus.isOn`.
 */
export async function newsletterPageMiddleware(
  config: MpaConfig,
  fetch: typeof globalThis.fetch = globalThis.fetch,
) {
  const newsletter = createNewsletterStatus({ apiUrl: config.apiUrl, fetch })
  await newsletter.refresh()
  return pageMiddleware(config, fetch, newsletter.isOn)
}
