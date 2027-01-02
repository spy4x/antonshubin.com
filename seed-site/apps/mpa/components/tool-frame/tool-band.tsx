import type { ComponentChildren, JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { eventAttrs } from "../../content/analytics.ts"
import { upperFirst } from "../../content/case-page.ts"
import { BOOK_HREF, BOOK_LABEL, requireOffer } from "../../content/home.ts"
import { MORE_TOOLS, TOOL_WORDS, type ToolEntry, type ToolSlug } from "../../content/tool-page.ts"
import { TOOLS } from "../../content/tools.ts"
import { TOOLS_WORDS } from "../../content/tools-page.ts"
import CopyButton from "../../islands/copy-button.tsx"
import { Band } from "../band.tsx"
import { ARROW, TEXT_LINK } from "../home-section.tsx"
import { LINE_LINK } from "./tool-hero.tsx"

/** The labelled install command, copy button and registry version line. */
export function ToolInstallLine(
  {
    slug,
    tool,
    id,
    method,
    install = tool.install,
    registry = tool.registry,
    version = tool.version,
    class: className = `mt-3`,
  }: {
    slug: ToolSlug
    tool: ToolEntry
    id: string
    method?: string
    install?: string
    registry?: string
    version?: string
    class?: string
  },
): JSX.Element | null {
  if (!install || !registry || !version) return null
  return (
    <div data-install class={`${className} text-sm`}>
      <p id={`${id}-label`} class="text-muted">{TOOLS_WORDS.install}</p>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <code id={id} class="wrap-anywhere">{install}</code>
        <CopyButton
          textToCopy={install}
          text={TOOLS_WORDS.copy}
          aria-label={`${TOOLS_WORDS.copyName} ${tool.name}${method ? ` using ${method}` : ``}`}
          class="min-w-32"
          {...eventAttrs(`tool-install-copy`, { item: slug })}
        />
      </div>
      <p class="mt-1 text-muted">
        {`${TOOLS_WORDS.from} ${registry}, ${TOOLS_WORDS.pinned} ${version}.`}
      </p>
    </div>
  )
}

/** The "Use it yourself" body: the paid cloud or your own server, else the licence or archive note. */
function Yourself(
  { slug, tool, licence, installMethod, bandInstall }: {
    slug: ToolSlug
    tool: ToolEntry
    licence?: string
    installMethod?: string
    bandInstall?: ComponentChildren
  },
): JSX.Element {
  const outbound = (to: string) => eventAttrs(`outbound`, { to, item: slug, place: `band` })
  return (
    <>
      {tool.live && tool.selfHost
        ? (
          <p class="mt-2 text-muted">
            <a href={tool.live.href} {...outbound(`live`)} class={TEXT_LINK}>
              {TOOL_WORDS.paidCloud}
            </a>{" "}
            {TOOL_WORDS.orSelfHost}{" "}
            <a href={tool.selfHost.href} {...outbound(`website`)} class={TEXT_LINK}>
              {tool.selfHost.label}
            </a>.
          </p>
        )
        : (
          <p class="mt-2 text-muted">
            {tool.status === `archived`
              ? TOOL_WORDS.archived
              : licence
              ? `The code is on GitHub under the ${licence} licence.`
              : `The code is on GitHub.`}
          </p>
        )}
      {bandInstall ?? (
        <ToolInstallLine
          slug={slug}
          tool={tool}
          id={`band-install-${slug}`}
          method={installMethod}
        />
      )}
      {tool.repo && (
        <p>
          <a href={`https://github.com/${tool.repo}`} {...outbound(`github`)} class={LINE_LINK}>
            {TOOL_WORDS.viewOnGitHub}
          </a>
        </p>
      )}
    </>
  )
}

/**
 * "Two ways to use it", side by side from 640px: run it yourself, or have me build it, with the
 * catalog item's price or one sentence, then Book and the way to the offer or the services.
 */
export function ToolBand(
  {
    slug,
    tool,
    licence,
    scheduleUrl,
    installMethod,
    bandInstall,
    yourself,
    buildLine = TOOL_WORDS.buildLine,
    buildLinks,
  }: {
    slug: ToolSlug
    tool: ToolEntry
    licence?: string
    scheduleUrl?: string
    installMethod?: string
    bandInstall?: ComponentChildren
    /** Replaces the "Use it yourself" column's body. */
    yourself?: ComponentChildren
    /** The "Have me build it" sentence of a tool without a catalog offer. */
    buildLine?: string
    /** Links after the offer or "Services" link. */
    buildLinks?: ComponentChildren
  },
): JSX.Element {
  const offer = tool.catalogSlug ? requireOffer(tool.catalogSlug) : undefined
  const more = offer
    ? { href: `/catalog/${offer.slug}`, label: TOOL_WORDS.offer }
    : { href: `/catalog`, label: TOOL_WORDS.services }
  return (
    <Band id="cta-bottom" tone="glow" labelledBy="two-ways" class="border-t border-subtle">
      <h2 id="two-ways" class="text-2xl font-semibold tracking-tight text-balance lg:text-3xl">
        {TOOL_WORDS.twoWays}
      </h2>
      <div class="mt-6 grid gap-8 sm:grid-cols-2">
        <section aria-labelledby="use-yourself">
          <h3 id="use-yourself" class="text-xl font-semibold">{TOOL_WORDS.yourself}</h3>
          {yourself ?? (
            <Yourself
              slug={slug}
              tool={tool}
              licence={licence}
              installMethod={installMethod}
              bandInstall={bandInstall}
            />
          )}
        </section>
        <section aria-labelledby="have-me-build">
          <h3 id="have-me-build" class="text-xl font-semibold">{TOOL_WORDS.build}</h3>
          {offer
            ? (
              <>
                <p class="mt-2 font-semibold">{offer.shortTitle}</p>
                <p class="mt-1 text-muted">
                  {offer.price} {TOOL_WORDS.separator} {offer.delivery}
                </p>
              </>
            )
            : <p class="mt-2 text-muted">{buildLine}</p>}
          <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
            {scheduleUrl && (
              <Button
                href={BOOK_HREF}
                size="lg"
                data-primary-cta=""
                {...eventAttrs(`book`, { place: `band`, item: slug })}
              >
                {BOOK_LABEL}
              </Button>
            )}
            <a
              href={more.href}
              {...eventAttrs(`cta`, { place: `band`, target: more.href })}
              class={`${LINE_LINK} text-sm`}
            >
              {more.label}
              {ARROW}
            </a>
            {buildLinks}
          </div>
        </section>
      </div>
    </Band>
  )
}

/** Three hand-picked tools as cards, then the way to all of them. */
export function ToolMore({ slug }: { slug: ToolSlug }): JSX.Element {
  return (
    <>
      <h2 id="more" class="text-2xl font-semibold tracking-tight">{TOOL_WORDS.more}</h2>
      <ul class="mt-4 grid gap-4 sm:grid-cols-3">
        {MORE_TOOLS[slug].map((other) => {
          const { name, job, status } = TOOLS[other]
          const href = `/tools/${other}`
          return (
            <li
              key={other}
              class="relative flex flex-col gap-2 rounded-xl border border-subtle bg-surface p-6 hover:border-border-strong"
            >
              <h3 class="text-lg font-semibold">
                <a
                  href={href}
                  {...eventAttrs(`cta`, { place: `body`, target: href })}
                  class="after:absolute after:inset-0"
                >
                  {name}
                </a>
              </h3>
              <p class="text-sm text-muted">{upperFirst(job)}.</p>
              <p class="mt-auto text-sm">
                <StatusMark status={status} />
              </p>
            </li>
          )
        })}
      </ul>
      <p class="mt-4 text-sm">
        <a
          href="/tools"
          {...eventAttrs(`cta`, { place: `body`, target: `/tools` })}
          class={LINE_LINK}
        >
          {TOOL_WORDS.allTools}
        </a>
      </p>
    </>
  )
}
