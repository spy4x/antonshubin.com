import type { JSX } from "preact"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { IconExternalLink } from "@spy4x/preact-icons"
import { eventAttrs } from "../content/analytics.ts"
import {
  DARECHAT_API_DOCS,
  dareEdges,
  dareFlows,
  type DareNode,
  dareTiers,
} from "../content/darechat-map.ts"
import { NewTabHint } from "./new-tab-hint.tsx"

const IN_FLOW = `In this flow`
const HEADING = `One backend for every app`
const DOCS_LINK = `Open the public API docs`

/** One box: its name, its note, and a check ("In this flow") while a flow that uses it is picked. */
function box(node: DareNode): JSX.Element {
  return (
    <li
      key={node.id}
      data-dare-node={node.id}
      data-flows={node.flows.join(` `) || undefined}
      data-elsewhere={node.elsewhere}
    >
      <b>{node.label}</b>
      {node.note && <small>{node.note}</small>}
      {node.flows.length > 0 && (
        <span data-dare-lit>
          <span class="sr-only">{IN_FLOW}</span>
        </span>
      )}
    </li>
  )
}

/**
 * DareChat's architecture as server HTML, like the infrastructure map: three rows of boxes, from
 * the apps to the services behind the APIs. A `RadioChips` row picks a flow; `styles.css`'s map
 * rules light the boxes and arrows it uses and show the description's sentence about it, so it
 * works without JavaScript and ships no island. Every word comes from `content/darechat-map.ts`.
 */
export function DareChatMap({ item }: { item: string }): JSX.Element {
  return (
    <section aria-labelledby="dare-map-heading" data-dare-map>
      <h2 id="dare-map-heading" class="mb-6 text-2xl font-semibold">{HEADING}</h2>
      <RadioChips
        legend="Pick a flow"
        legendClass="text-sm font-semibold"
        name="dare-flow"
        defaultValue={dareFlows[0].id}
        optionsClass="mt-3"
        options={dareFlows.map((f) => ({
          value: f.id,
          id: `dare-flow-${f.id}`,
          label: f.label,
          inputAttributes: eventAttrs(`case-try`, { item, part: `map`, step: f.id }),
        }))}
      />
      <div class="mt-4 grid" aria-live="polite">
        {dareFlows.map((f) => (
          <p key={f.id} data-dare-sentence={f.id} class="col-start-1 row-start-1">
            <span class="font-semibold">{f.label}:</span> {f.sentence}.
          </p>
        ))}
      </div>
      <ol class="mt-6 grid gap-3">
        {dareTiers.map((tier) => (
          <li key={tier.id} data-dare-tier={tier.id}>
            <h3 class="text-base font-semibold sm:text-lg">{tier.title}</h3>
            {tier.note && <p class="text-sm text-muted">{tier.note}</p>}
            <ul>{tier.nodes.map(box)}</ul>
            {dareEdges.filter((e) => e.after === tier.id).map((e) => (
              <p key={e.id} data-dare-edge={e.id} data-flows={e.flow}>
                <span>
                  <span class="text-foreground">{e.from}</span> {e.verb}
                </span>
              </p>
            ))}
          </li>
        ))}
      </ol>
      <a
        href={DARECHAT_API_DOCS}
        target="_blank"
        rel="noopener noreferrer"
        data-dare-api-docs
        {...eventAttrs(`outbound`, { to: `darechat.me`, item })}
        class="mt-6 inline-flex min-h-11 items-center gap-1 text-sm underline decoration-border-strong underline-offset-4 hover:decoration-current"
      >
        {DOCS_LINK}
        <IconExternalLink class="size-4" />
        <NewTabHint />
      </a>
    </section>
  )
}
