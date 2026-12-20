import { Fragment } from "preact"
import type { JSX } from "preact"
import { eventAttrs } from "../content/analytics.ts"
import {
  INFRA_LANES,
  type InfraLane,
  infraNode,
  laneConnections,
} from "../content/infrastructure.ts"
import { TEXT_LINK } from "./home-section.tsx"
import { NewTabHint } from "./new-tab-hint.tsx"

/**
 * A connector's arrow, drawn in CSS and one triangle, never read aloud: the verb beside it says the
 * same in words. It points the way the arrow runs, down or up below 1024px and right or left from
 * it. The reversed flex direction puts the head first for a backward arrow.
 */
function Arrow({ forward }: { forward: boolean }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      class={`flex items-center ${
        forward ? "flex-col lg:flex-row" : "flex-col-reverse lg:flex-row-reverse"
      }`}
    >
      <span class="block h-3 w-0.5 bg-(--color-border-strong) lg:h-0.5 lg:w-12" />
      <svg
        viewBox="0 0 10 10"
        class={`-m-px size-2.5 fill-(--color-border-strong) ${
          forward ? "lg:-rotate-90" : "rotate-180 lg:rotate-90"
        }`}
      >
        <path d="M0 0h10L5 10z" />
      </svg>
    </span>
  )
}

/**
 * A box label that wraps only after a dot, never mid-word: a hostname in a narrow box reads "dash."
 * then "antonshubin.com", not "dash.antons…". Each piece is its own span, so a browser test can see
 * it stays on one line.
 */
function Label({ text }: { text: string }): JSX.Element {
  const parts = text.split(".")
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          <span data-label-part>{i < parts.length - 1 ? `${part}.` : part}</span>
          {i < parts.length - 1 && <wbr />}
        </Fragment>
      ))}
    </>
  )
}

/** One lane: a chain of linked boxes joined by labelled arrows, all in one piece of markup. */
function Lane({ lane }: { lane: InfraLane }): JSX.Element {
  const links = laneConnections(lane)
  return (
    <li
      data-infra-lane={lane.id}
      class="rounded-xl border border-subtle bg-surface p-3 sm:p-6"
    >
      <h3 class="mb-2 text-base font-semibold sm:mb-3 sm:text-lg">{lane.title}</h3>
      <ol class="flex flex-col lg:flex-row lg:items-stretch lg:justify-start">
        {lane.nodes.map((id, i) => {
          const node = infraNode(id)
          const link = links[i - 1]
          return (
            <Fragment key={node.id}>
              {link && (
                <li
                  key={`${link.edge.from}-${link.edge.to}`}
                  data-infra-edge={`${link.edge.from}-${link.edge.to}`}
                  class="flex flex-row items-center justify-center gap-2 text-xs text-muted lg:w-20 lg:shrink-0 lg:flex-col lg:gap-1 lg:px-2"
                >
                  <Arrow forward={link.forward} />
                  <span class="font-semibold">{link.edge.verb}</span>
                </li>
              )}
              <li
                data-infra-node={node.id}
                class="relative rounded-lg border border-subtle bg-canvas px-3 py-2 lg:min-w-0 lg:max-w-52 lg:flex-1 lg:py-3"
              >
                <a
                  href={node.href}
                  {...(node.external
                    ? {
                      target: "_blank",
                      rel: "noopener noreferrer",
                      ...eventAttrs(`outbound`, { to: node.id }),
                    }
                    : eventAttrs(`cta`, { place: `map`, target: node.href }))}
                  class={`font-semibold break-words after:absolute after:inset-0 ${TEXT_LINK}`}
                >
                  <Label text={node.label} />
                  {node.external && <NewTabHint />}
                </a>
                <p class="text-xs text-muted">{node.job}</p>
              </li>
            </Fragment>
          )
        })}
      </ol>
      {lane.post && (
        <p class="mt-2 text-sm">
          <a
            href={lane.post.href}
            {...eventAttrs(`cta`, { place: `map`, target: lane.post.href })}
            class={`inline-flex min-h-11 items-center ${TEXT_LINK}`}
          >
            {lane.post.label}
          </a>
        </p>
      )}
    </li>
  )
}

/**
 * The map of `/infrastructure`: the lanes of `content/infrastructure.ts` drawn as HTML. Every box
 * is a real link, every connector carries its verb as visible text and a decorative arrow. No
 * script, no image.
 */
export function InfraMap(): JSX.Element {
  return (
    <ul class="grid gap-3 sm:gap-4">
      {INFRA_LANES.map((lane) => <Lane key={lane.id} lane={lane} />)}
    </ul>
  )
}
