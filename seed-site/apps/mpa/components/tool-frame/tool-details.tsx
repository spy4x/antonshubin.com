import type { ComponentChildren, JSX } from "preact"
import { Card } from "@spy4x/preact-ui/card"
import { IconCheck } from "@spy4x/preact-icons"
import { StatusMark, type StatusMarkStatus } from "@spy4x/preact-ui/status-mark"
import { eventAttrs } from "../../content/analytics.ts"
import { TOOL_WORDS, type ToolEntry, type ToolSlug } from "../../content/tool-page.ts"
import { TOOLS } from "../../content/tools.ts"
import { checkedLabel, type ToolsLive } from "../../content/tools-live.ts"
import { Fact, FactCard, FactStatus } from "../fact-card.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import { LINE_LINK } from "./tool-hero.tsx"
import { Block } from "./tool-middle.tsx"

/** Fewer stars than this say nothing worth a row. */
const MIN_STARS_SHOWN = 25

/** The word and mark for a pipeline's status. */
function ciReading(status: string | undefined): { label: string; mark: StatusMarkStatus } {
  switch (status) {
    case `success`:
      return { label: `Passing`, mark: `ready` }
    case `failure`:
    case `error`:
    case `killed`:
      return { label: `Failing`, mark: `known-issue` }
    case `running`:
    case `pending`:
      return { label: `Running`, mark: `wip` }
    default:
      return { label: `Unknown`, mark: `wip` }
  }
}

interface ToolDetailsProps {
  slug: ToolSlug
  tool: ToolEntry
  live: ToolsLive
  licence?: string
  beside?: ComponentChildren
}

/** The facts card. A row without a value is left out. */
function ToolFacts({ slug, tool, live, licence }: ToolDetailsProps): JSX.Element {
  const repository = tool.repo && `https://github.com/${tool.repo}`
  const snapshot = tool.repo ? live.snapshot.repos[tool.repo] : undefined
  const ci = tool.ciUrl && snapshot ? ciReading(snapshot.ci?.status) : undefined
  const outbound = (to: string) => eventAttrs(`outbound`, { to, item: slug, place: `card` })
  return (
    <FactCard label={TOOL_WORDS.factsLabel}>
      <h2 class="mb-3 text-lg font-semibold">{TOOL_WORDS.facts}</h2>
      <dl class="space-y-2 text-sm">
        <Fact term={TOOL_WORDS.status}>
          <FactStatus status={tool.status} />
        </Fact>
        {tool.builtOn && (
          <Fact term={TOOL_WORDS.builtOn}>
            <a href={`/tools/${tool.builtOn}`} class={LINE_LINK}>{TOOLS[tool.builtOn].name}</a>
            {`${TOOL_WORDS.builtOnRole} ${TOOLS[tool.builtOn].job}`}
          </Fact>
        )}
        {licence && <Fact term={TOOL_WORDS.licence}>{licence}</Fact>}
        {tool.version && tool.registry && (
          <Fact term={TOOL_WORDS.version}>
            <span data-version>{tool.version}</span>
            {TOOL_WORDS.on}
            {tool.registryUrl
              ? (
                <a href={tool.registryUrl} {...outbound(`registry`)} class={LINE_LINK}>
                  {tool.registry}
                </a>
              )
              : tool.registry}
          </Fact>
        )}
        {tool.runtime && <Fact term={TOOL_WORDS.runsOn}>{tool.runtime}</Fact>}
        {tool.website && (
          <Fact term={TOOL_WORDS.website}>
            <a href={tool.website} {...outbound(`website`)} class={LINE_LINK}>
              {new URL(tool.website).host}
            </a>
          </Fact>
        )}
        {tool.live && (
          <Fact term={TOOL_WORDS.live}>
            <a href={tool.live.href} {...outbound(`live`)} class={LINE_LINK}>{tool.live.label}</a>
          </Fact>
        )}
        {tool.repo && (
          <Fact term={TOOL_WORDS.code}>
            <span class="break-words">{tool.repo}</span>
            {snapshot && snapshot.stars >= MIN_STARS_SHOWN && (
              <span class="text-muted">, {snapshot.stars} {TOOL_WORDS.stars}</span>
            )}
          </Fact>
        )}
        {ci && (
          <Fact term={TOOL_WORDS.ci}>
            <a
              href={tool.ciUrl}
              data-ci-status={ci.label}
              class="inline-flex min-h-11 items-center"
            >
              <span class="sr-only">{TOOL_WORDS.ci}</span>
              <FactStatus status={ci.mark} label={ci.label} />
            </a>
            <span data-checked class="block text-muted">{checkedLabel(live, tool.repo)}.</span>
          </Fact>
        )}
      </dl>
      {repository && (
        <p class="mt-4 border-t border-subtle pt-2 text-sm">
          <a href={repository} {...outbound(`github`)} class={LINE_LINK}>
            {TOOL_WORDS.viewOnGitHub}
          </a>
        </p>
      )}
    </FactCard>
  )
}

/** "Where it stands": what works today, what is not built yet and where the rest is. */
function ToolStanding(
  { slug, tool }: { slug: ToolSlug; tool: ToolEntry },
): JSX.Element {
  const hasNotYet = (tool.notYet?.length ?? 0) > 0
  return (
    <Block id="standing" heading={TOOL_WORDS.standing}>
      <Card class="mt-6">
        <div class="p-6">
          <h3 class="text-lg font-semibold">{TOOL_WORDS.works}</h3>
          <ul class="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {tool.works?.map((line) => (
              <li key={line} class="flex gap-3">
                <IconCheck class="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          {hasNotYet && (
            <>
              <h3 class="mt-6 text-lg font-semibold">{TOOL_WORDS.notYet}</h3>
              <ul class="mt-3 list-disc space-y-2 ps-6 text-muted">
                {tool.notYet?.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </>
          )}
          {tool.knownIssue && (
            <p data-known-issue class="mt-6 text-muted">
              <StatusMark status="known-issue" class="me-2 text-foreground" />
              {tool.knownIssue.text}{" "}
              <a
                href={tool.knownIssue.link.href}
                {...eventAttrs(`outbound`, { to: `issues`, item: slug, place: `body` })}
                class={TEXT_LINK}
              >
                {tool.knownIssue.link.label}
              </a>
            </p>
          )}
        </div>
        {tool.repo && (
          <p class="border-t border-subtle px-6 py-4 text-muted">
            {hasNotYet ? TOOL_WORDS.rest : TOOL_WORDS.notYetFooter}{" "}
            <a
              href={`https://github.com/${tool.repo}/issues`}
              {...eventAttrs(`outbound`, { to: `issues`, item: slug, place: `body` })}
              class={TEXT_LINK}
            >
              {TOOL_WORDS.openIssues}
            </a>.
          </p>
        )}
      </Card>
    </Block>
  )
}

/** A list of one-line reasons for or against. */
function Reasons(
  { id, heading, lines }: { id: string; heading: string; lines: readonly string[] },
): JSX.Element {
  return (
    <Block id={id} heading={heading}>
      <ul class="mt-3 list-disc space-y-2 ps-6 text-muted">
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </Block>
  )
}

/**
 * "Where it stands" beside the facts card from 1024px, then "Use it if", "Skip it if" and
 * "Posts about it". A tool with none of those has the facts card alone, in a narrow column.
 */
export function ToolDetails(props: ToolDetailsProps): JSX.Element {
  const { tool, beside } = props
  if (beside) {
    return (
      <div class="mt-16 space-y-12">
        <div class="grid gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div class="min-w-0">{beside}</div>
          <div class="lg:sticky lg:top-24">
            <ToolFacts {...props} />
          </div>
        </div>
        {(tool.useIf?.length || tool.dontUseIf?.length) && (
          <div class="grid gap-x-8 gap-y-12 sm:grid-cols-2">
            {tool.useIf && <Reasons id="fit" heading={TOOL_WORDS.useIf} lines={tool.useIf} />}
            {tool.dontUseIf && (
              <Reasons id="skip" heading={TOOL_WORDS.skipIf} lines={tool.dontUseIf} />
            )}
          </div>
        )}
      </div>
    )
  }
  if (!tool.works) {
    if (!tool.useIf?.length && !tool.dontUseIf?.length) {
      return (
        <div class="mt-16 max-w-2xl lg:max-w-80">
          <ToolFacts {...props} />
        </div>
      )
    }
    return (
      <div class="mt-16 grid gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div class="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-8">
          <ToolFacts {...props} />
        </div>
        <div class="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:col-start-1 lg:row-start-1">
          {tool.useIf && <Reasons id="fit" heading={TOOL_WORDS.useIf} lines={tool.useIf} />}
          {tool.dontUseIf && (
            <Reasons id="skip" heading={TOOL_WORDS.skipIf} lines={tool.dontUseIf} />
          )}
        </div>
      </div>
    )
  }
  return (
    <div class="mt-16 space-y-12">
      <div class="grid gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <ToolStanding slug={props.slug} tool={tool} />
        <ToolFacts {...props} />
      </div>
      <div class={`grid gap-x-8 gap-y-12 sm:grid-cols-2 ${tool.posts ? `lg:grid-cols-3` : ``}`}>
        {tool.useIf && <Reasons id="fit" heading={TOOL_WORDS.useIf} lines={tool.useIf} />}
        {tool.dontUseIf && <Reasons id="skip" heading={TOOL_WORDS.skipIf} lines={tool.dontUseIf} />}
        {tool.posts && (
          <Block id="posts" heading={TOOL_WORDS.posts}>
            <ul class="mt-3 space-y-4">
              {tool.posts.map((post) => (
                <li key={post.href}>
                  <Card data-story class="p-6">
                    <a
                      href={post.href}
                      {...eventAttrs(`cta`, { place: `body`, target: post.href })}
                      class={LINE_LINK}
                    >
                      {post.label}
                    </a>
                  </Card>
                </li>
              ))}
            </ul>
          </Block>
        )}
      </div>
    </div>
  )
}
