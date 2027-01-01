import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { ToolsHub } from "../../components/tools-hub/tools-hub.tsx"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { checkedLabel } from "../../content/tools-live.ts"
import {
  STATUS_MEANINGS,
  TOOLS_PATH,
  TOOLS_WORDS,
  toolsHead,
  toolsJsonLd,
} from "../../content/tools-page.ts"
import { ARCHIVE, SECTIONS, SPOTLIGHT, TOOLS } from "../../content/tools.ts"
import { siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The statuses some entry shows, in page order: the only ones the key explains. */
function shownStatuses() {
  return new Set([
    TOOLS[SPOTLIGHT].status,
    ...SECTIONS.flatMap((section) =>
      `slugs` in section
        ? section.slugs.map((slug) => TOOLS[slug].status)
        : section.rows.map((row) => row.status)
    ),
    ...ARCHIVE.map((slug) => TOOLS[slug].status),
  ])
}

/** The open-source tools index: a spotlight, the sections and a closed archive. */
export default define.page(function Tools({ state }) {
  const origin = state.webAppOrigin
  const live = state.toolsLive()
  const { title, description } = toolsHead()
  const head = {
    title,
    fullTitle: true,
    description,
    ogType: `website` as const,
    image: { url: `${origin}/img/og/tools.png`, alt: title, width: 1200, height: 630 },
    jsonLd: [
      ...SITE_JSON_LD,
      toolsJsonLd(origin),
      siteBreadcrumbsJsonLd(origin, TOOLS_PATH, TOOLS_WORDS.crumb),
    ],
  }
  return (
    <SiteFrame state={state} path={TOOLS_PATH} head={head}>
      <Band labelledBy="tools-heading">
        <h1 id="tools-heading" class="text-3xl font-semibold leading-tight sm:text-5xl">
          {TOOLS_WORDS.heading}
        </h1>
        <p class="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
          {TOOLS_WORDS.intro}
        </p>
        <ToolsHub live={live} />
      </Band>
      <ClosingBand
        scheduleUrl={state.scheduleUrl}
        promiseIds={[]}
        links={[{ href: `/catalog`, label: TOOLS_WORDS.services }]}
      >
        <p class="text-xl">{TOOLS_WORDS.bandLine}</p>
      </ClosingBand>
      <Band>
        <p data-checked class="text-sm text-muted">
          {`${TOOLS_WORDS.versions} ${checkedLabel(live)}.`}
        </p>
        <details data-status-key class="mt-6 border-t border-subtle pt-4">
          <summary class="min-h-11 cursor-pointer rounded-sm py-2.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-focus sm:min-h-9 sm:py-1.5">
            {TOOLS_WORDS.statusKey}
          </summary>
          <dl class="mt-4 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
            {[...shownStatuses()].map((status) => (
              <div key={status} class="contents">
                <dt>
                  <StatusMark status={status} />
                </dt>
                <dd class="mb-2 text-muted sm:mb-0">{STATUS_MEANINGS[status]}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Band>
    </SiteFrame>
  )
})
