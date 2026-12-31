import type { JSX } from "preact"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { eventAttrs } from "../../content/analytics.ts"
import { upperFirst } from "../../content/case-page.ts"
import { requireOffer } from "../../content/home.ts"
import { MORE_TOOLS, TOOL_WORDS, type ToolEntry, type ToolSlug } from "../../content/tool-page.ts"
import { TOOLS } from "../../content/tools.ts"
import { ClosingBand } from "../closing-band.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import { LINE_LINK } from "./tool-hero.tsx"

/** The "Use it yourself" body: the paid cloud or your own server, else the archive note. */
function Yourself({ slug, tool }: { slug: ToolSlug; tool: ToolEntry }): JSX.Element {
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
        : <p class="mt-2 text-muted">{TOOL_WORDS.archived}</p>}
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
 * "Two ways to use it": run it yourself, or have me build it, with the catalog item's price or one
 * sentence, then Book and the way to the offer or the services.
 */
export function ToolBand(
  { slug, tool, scheduleUrl }: { slug: ToolSlug; tool: ToolEntry; scheduleUrl?: string },
): JSX.Element {
  const offer = tool.catalogSlug ? requireOffer(tool.catalogSlug) : undefined
  return (
    <ClosingBand
      heading={TOOL_WORDS.twoWays}
      scheduleUrl={scheduleUrl}
      item={slug}
      promiseIds={[]}
      links={[
        offer
          ? { href: `/catalog/${offer.slug}`, label: TOOL_WORDS.offer }
          : { href: `/catalog`, label: TOOL_WORDS.services },
      ]}
    >
      <div>
        <h3 class="text-xl font-semibold">{TOOL_WORDS.yourself}</h3>
        <Yourself slug={slug} tool={tool} />
      </div>
      <div>
        <h3 class="text-xl font-semibold">{TOOL_WORDS.build}</h3>
        {offer
          ? (
            <>
              <p class="mt-2 font-semibold">{offer.shortTitle}</p>
              <p class="mt-1 text-muted">
                {offer.price} {TOOL_WORDS.separator} {offer.delivery}
              </p>
            </>
          )
          : <p class="mt-2 text-muted">{TOOL_WORDS.buildLine}</p>}
      </div>
    </ClosingBand>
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
