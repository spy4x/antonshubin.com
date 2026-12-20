// deno-lint-ignore-file ui-text/no-literal
// The author's own site is English at every address (`SITE_LANGUAGES`), so its error pages are not
// translated.
import type { JSX } from "preact"
import { type Context, HttpError } from "@spy4x/preact-server"
import { IconWrench } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { TAP_AREA, TEXT_LINK } from "./components/home-section.tsx"
import { eventAttrs } from "./content/analytics.ts"
import { BOOK_HREF } from "./content/home.ts"
import { EMAIL } from "./content/home-json-ld.ts"
import { NAV_SECTIONS } from "./content/nav-sections.ts"
import { pathLanguage } from "./languages.ts"
import { SiteFrame } from "./site.tsx"
import { SiteLanguage } from "./use-site.tsx"
import type { State } from "./utils.ts"

/** The sections a lost visitor most likely wants, in this order. */
const SUGGESTED = [`/work`, `/tools`, `/blog`]

/**
 * The buttons of the 404 page. A dead link inside a section (`/blog/no-such-post`) most likely
 * wanted that section, so its "Back to" button comes first; any other address starts with Home.
 * Work, Tools and Writing follow in their usual order, minus the one already first.
 */
export function notFoundButtons(path: string): { href: string; label: string }[] {
  const trimmed = path.length > 1 && path.endsWith(`/`) ? path.slice(0, -1) : path
  const section = NAV_SECTIONS.find(({ href }) =>
    trimmed === href || trimmed.startsWith(`${href}/`)
  )
  return [
    section
      ? { href: section.href, label: `Back to ${section.label}` }
      : { href: `/`, label: `Home` },
    ...SUGGESTED.filter((href) => href !== section?.href).map((href) =>
      NAV_SECTIONS.find((other) => other.href === href)!
    ),
  ]
}

/**
 * The page for an error no route handled, inside the site's frame: "Page not found" for the 404 of
 * an unknown address, "Server error" for anything else. `pageMiddleware` renders it inside the
 * middleware chain, so it carries the security headers; the website's server has no
 * `routes/_error.tsx`.
 *
 * A server error is logged with the request's method and path. The query is left out: a
 * newsletter page's query holds the visitor's token.
 */
export function renderErrorPage(ctx: Context<State>, error: unknown): Promise<Response> {
  const status = error instanceof HttpError ? error.status : 500
  if (status >= 500) console.error(`${ctx.req.method} ${ctx.url.pathname} failed:`, error)
  const { language, path } = pathLanguage(ctx.url.pathname)
  return Promise.resolve(ctx.render(
    <SiteLanguage language={language}>
      <ErrorPage state={ctx.state} path={path} notFound={status === 404} />
    </SiteLanguage>,
    { status },
  ))
}

const NOT_FOUND_LEAD =
  `The link might be broken, or the page may have been moved. These are the places people usually want.`

/** The error page's content: the old website's 404 and 500 wording. */
function ErrorPage(
  { state, path, notFound }: { state: State; path: string; notFound: boolean },
): JSX.Element {
  const head = notFound
    ? { title: `Page not found — Anton Shubin`, description: NOT_FOUND_LEAD, noindex: true }
    : {
      title: `Server error — Anton Shubin`,
      description: `Something went wrong on my end.`,
      noindex: true,
    }
  return (
    <SiteFrame state={state} path={path} head={head}>
      <section
        aria-labelledby="error-title"
        class="site-glow flex min-h-[60vh] items-center"
        data-e2e="error-page"
        data-analytics-view={notFound ? "not-found" : "error-page"}
      >
        <div class="mx-auto flex w-full max-w-2xl flex-col items-start gap-6 px-4 py-16">
          {notFound ? <NotFound path={path} /> : <ServerError />}
        </div>
      </section>
    </SiteFrame>
  )
}

/** The 404 content: a title, a line, buttons to the sections and an email line. */
function NotFound({ path }: { path: string }): JSX.Element {
  return (
    <>
      <h1 id="error-title" class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Page not found
      </h1>
      <p class="max-w-md text-pretty text-muted">{NOT_FOUND_LEAD}</p>
      <div class="flex flex-wrap gap-3">
        {notFoundButtons(path).map(({ href, label }) => (
          <Button key={href} href={href} variant="outline">{label}</Button>
        ))}
      </div>
      <p class="text-sm text-muted">
        Still lost? Email me at{" "}
        <a
          href={`mailto:${EMAIL}`}
          {...eventAttrs(`outbound`, { to: `email` })}
          class={`${TAP_AREA} ${TEXT_LINK}`}
        >
          {EMAIL}
        </a>.
      </p>
    </>
  )
}

/** The 500 content: a wrench, the status, what happened and the way out. */
function ServerError(): JSX.Element {
  return (
    <>
      <IconWrench class="size-16 text-muted" aria-hidden="true" />
      <h1 id="error-title" class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        500
      </h1>
      <p class="text-xl text-muted">Something went wrong on my end.</p>
      <p class="max-w-md text-pretty text-muted">
        An unexpected error occurred. I have been notified and will look into it shortly.
      </p>
      <div class="flex flex-wrap gap-3">
        <Button href="/" variant="outline">← Back to home</Button>
        <Button href={BOOK_HREF} variant="outline">Report this issue</Button>
      </div>
    </>
  )
}
