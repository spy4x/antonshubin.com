// deno-lint-ignore-file ui-text/no-literal
import { type ComponentChildren, Fragment, type JSX } from "preact"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { eventAttrs } from "../../content/analytics.ts"
import CopyButton from "../../islands/copy-button.tsx"

/** One state a card can be in, with its real crop from the staged oko demo. */
interface CardState {
  value: `up` | `down` | `unknown`
  label: string
  note: string
  alt: string
}

/** The state chosen before any click: its picture and note show first. */
const FIRST_STATE = `up`

const STATES: CardState[] = [
  {
    value: `up`,
    label: `Up`,
    note: `Up, down and 30-day uptime come from gatus.`,
    alt: `An oko card for Audiobooks, up, with a 30-day uptime pill reading 90.32%.`,
  },
  {
    value: `down`,
    label: `Down`,
    note: `The card gets a red border and keeps its 30-day uptime from gatus.`,
    alt: `An oko card for Audiobooks, down: a red border, and a grey pill reading 80.00%.`,
  },
  {
    value: `unknown`,
    label: `Gatus didn't answer`,
    note:
      `When gatus gives no answer for a service, the card gets a dashed "unknown" marker instead of a red border, and the section counter reports it separately. Failed upstream is not the same as failed service.`,
    alt:
      `An oko card for Audiobooks with a dashed border and an unknown marker instead of an uptime pill.`,
  },
]

/** The field numbers placed on the card crop and in the JSON; coordinates live in styles.css. */
const MARKERS = [1, 2, 3, 4, 5, 6]

/** The Audiobooks entry from oko's docs/configuration.md, line by line, with each field number. */
const LINES: { text: string; field?: number }[] = [
  { text: `{` },
  { text: `  "name": "Audiobooks",`, field: 1 },
  { text: `  "url": "https://books.\${DOMAIN}",`, field: 2 },
  { text: `  "icon": "📚",`, field: 3 },
  { text: `  "description": "Audiobook and podcast library with streaming",`, field: 4 },
  { text: `  "product": "Audiobookshelf",`, field: 5 },
  { text: `  "product_url": "https://www.audiobookshelf.org/",`, field: 5 },
  { text: `  "endpoint": "home_audiobookshelf",`, field: 6 },
  { text: `  "gatus_host": "uptime-cloud"`, field: 6 },
  { text: `}` },
]

/** What each number means, from oko's docs/configuration.md. */
const LEGEND = [
  <span key="1">
    <code>name</code> — the card's title. Required.
  </span>,
  <span key="2">
    <code>url</code> — where the card links. <code>{`\${DOMAIN}`}</code> is replaced with the{" "}
    <code>DOMAIN</code> env var. Required.
  </span>,
  <span key="3">
    <code>icon</code> — any emoji or short text.
  </span>,
  <span key="4">
    <code>description</code> — the line under the title.
  </span>,
  <span key="5">
    <code>product</code> + <code>product_url</code>{" "}
    — a small attribution link below the description, only when <code>product_url</code> is set.
  </span>,
  <span key="6">
    <code>endpoint</code> + <code>gatus_host</code>{" "}
    — the gatus lookup. Set both or neither; with neither, the card has no status pill.
  </span>,
]

/** "What it is not": oko's docs/how-it-works.md "What Oko is NOT", shortened in its own words. */
const NOT = [
  `Not a status page generator.`,
  `Not a metrics dashboard: oko reads gatus badges.`,
  `Not a gatus replacement.`,
  `Not a health-check tool: oko never probes services itself.`,
]

/** The README's quick start, verbatim. */
const COMPOSE = `# compose.yml
services:
  oko:
    image: ghcr.io/spy4x/oko:latest
    restart: unless-stopped
    ports: ["8080:8080"]
    environment:
      DOMAIN: example.com                # replaces \${DOMAIN} in service URLs
      UPTIME_HOSTS: uptime.example.com   # your gatus host(s), comma-separated
      CONFIG_PATH: /config/config.json
    volumes: ["./oko:/config:ro,z"]`

const CONFIG = `{
  "title": "Jane Doe's servers",
  "servers": [
    {
      "name": "Home",
      "services": [
        {
          "name": "Photos",
          "url": "https://photos.\${DOMAIN}",
          "icon": "📷",
          "endpoint": "home_photos",
          "gatus_host": "uptime"
        }
      ]
    }
  ]
}`

/** A small numbered circle; decorative, the legend carries the meaning. */
function Marker(
  { n, class: extra = ``, ...data }: {
    n: number
    class?: string
    "data-oko-marker"?: number
  },
): JSX.Element {
  return (
    <span
      {...data}
      aria-hidden="true"
      class={`grid size-5 place-items-center rounded-full bg-foreground text-xs font-semibold text-canvas ${extra}`}
    >
      {n}
    </span>
  )
}

/** A file of oko's quick start or config, with its name and a Copy button named after the file. */
function CodeBlock(
  { id, file, textToCopy, code, children }: {
    id: string
    file: string
    textToCopy: string
    code?: string
    children?: ComponentChildren
  },
): JSX.Element {
  return (
    <div
      role="group"
      aria-labelledby={`${id}-file`}
      class="min-w-0 overflow-hidden rounded-xl border border-subtle bg-surface"
    >
      <div class="flex items-center justify-between gap-3 border-b border-subtle px-4 py-1">
        <span id={`${id}-file`} class="font-mono text-sm text-muted">
          {file}
        </span>
        <CopyButton
          textToCopy={textToCopy}
          text="Copy"
          aria-label={`Copy ${file}`}
          {...eventAttrs(`tool-install-copy`, { item: `oko` })}
        />
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={file}
        class="min-w-0 overflow-x-auto px-4 py-3 text-sm leading-6 text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
      ><code id={id}>{children ?? code}</code></pre>
    </div>
  )
}

/** "From config to card": config.json beside the card's up, down and unknown crops. */
export function ConfigToCard(): JSX.Element {
  return (
    <section id="oko-config-to-card" aria-labelledby="config-to-card">
      <h2 id="config-to-card" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        From config to card
      </h2>
      <div class="mt-6 grid gap-8 lg:grid-cols-12 lg:items-start">
        <div class="min-w-0 lg:col-span-5 lg:col-start-8 lg:row-start-1">
          <RadioChips
            legend="What gatus says"
            legendClass="mb-2 text-sm text-muted"
            name="oko-card-state"
            defaultValue={FIRST_STATE}
            options={STATES.map((s) => ({
              value: s.value,
              label: s.label,
              id: `oko-state-${s.value}`,
              inputAttributes: eventAttrs(`tool-try`, {
                item: `oko`,
                part: `state:${s.value}`,
              }),
            }))}
          />
          {
            /* The card crops are dark-mode screenshots, so the preview stays dark in both themes
              so the light-on-dark numbered markers keep high contrast. */
          }
          <div data-theme="ink" class="dark relative mt-4 max-w-sm rounded-xl">
            {STATES.map((s) => (
              <div key={s.value} data-oko-state={s.value}>
                <img
                  src={`/img/tools/oko/card-${s.value}.webp`}
                  alt={s.alt}
                  width={496}
                  height={390}
                  loading="lazy"
                  decoding="async"
                  class="block h-auto w-full rounded-xl"
                />
              </div>
            ))}
            {MARKERS.map((n) => (
              <span
                key={n}
                data-oko-marker-pos={n}
                class="absolute -translate-y-1/2"
              >
                <Marker n={n} data-oko-marker={n} />
              </span>
            ))}
          </div>
          {STATES.map((s) => (
            <p
              key={s.value}
              data-oko-state={s.value}
              class="mt-3 max-w-sm text-sm text-muted"
            >
              {s.note}
            </p>
          ))}
          <p class="mt-3 max-w-sm text-sm text-muted">
            These pictures come from the October 2026 demo. The cards have been redrawn since, and a
            down card now also says “down”.
          </p>
        </div>
        <div class="min-w-0 lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <p id="oko-config-hint" class="mb-2 text-sm text-muted">
            Hover or focus a line to see its field on the card.
          </p>
          <CodeBlock
            id="oko-config-entry"
            file="config.json (one service)"
            textToCopy={LINES.map((l) => l.text).join(`\n`)}
          >
            {LINES.map((l, i) => (
              <span
                key={i}
                data-line={l.field}
                tabIndex={l.field ? 0 : undefined}
                class="block"
              >
                {
                  /* A wrapped URL breaks after a slash, never mid-name. The text is the line grid's
                     one item: Firefox makes a bare <wbr> a grid cell of its own. */
                }
                <span>
                  {l.text.split(/(?<=\/)/).map((part, j) => (
                    <Fragment key={j}>
                      {j > 0 && <wbr />}
                      {part}
                    </Fragment>
                  ))}
                  {`\n`}
                </span>
              </span>
            ))}
          </CodeBlock>
          <p class="mt-3 text-sm text-muted">
            Change <code>config.json</code>{" "}
            and the next page load shows it. No restart, no database, no accounts.
          </p>
          <ol class="mt-6 grid gap-x-8 gap-y-3 text-sm text-muted sm:grid-cols-2">
            {LEGEND.map((text, i) => (
              <li key={i} class="flex gap-3">
                <Marker n={i + 1} class="shrink-0" />
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/** "What it is not" bullets. */
export function WhatItIsNot(): JSX.Element {
  return (
    <section aria-labelledby="not">
      <h2 id="not" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        What it is not
      </h2>
      <ul class="mt-4 grid gap-x-8 gap-y-2 text-muted sm:grid-cols-2">
        {NOT.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </section>
  )
}

/** The README's quick start compose.yml and config.json blocks. */
export function QuickStart(): JSX.Element {
  return (
    <section aria-labelledby="quick-start">
      <h2 id="quick-start" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        Quick start
      </h2>
      <div class="mt-6 grid max-w-6xl gap-6">
        <CodeBlock id="oko-compose" file="compose.yml" textToCopy={COMPOSE} code={COMPOSE} />
        <CodeBlock id="oko-config" file="oko/config.json" textToCopy={CONFIG} code={CONFIG} />
      </div>
      <p class="mt-4 max-w-2xl text-muted">
        Save the second block as <code>oko/config.json</code>, run <code>docker compose up -d</code>
        {" "}
        and open <code>http://localhost:8080</code>. <code>endpoint</code>{" "}
        is the gatus endpoint's key, and <code>gatus_host</code> is the first label of a host in
        {" "}
        <code>UPTIME_HOSTS</code>.
      </p>
      <p class="mt-4 max-w-2xl text-muted">
        The quick start runs the <code>latest</code> image. In the older <code>1.0.0</code>{" "}
        image, the search only filters the cards and the page is always dark.
      </p>
    </section>
  )
}
