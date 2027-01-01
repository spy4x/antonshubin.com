// deno-lint-ignore-file ui-text/no-literal
import type { JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import CopyButton from "../../islands/copy-button.tsx"

/**
 * zond's README diagram (docs/diagram-dark.svg), its alt text, and the same diagram stacked in one
 * column for phones (`narrow`, drawn for this page).
 */
const DIAGRAM = {
  src: `/img/tools/zond/diagram.svg`,
  narrow: {
    src: `/img/tools/zond/diagram-narrow.svg`,
    width: 360,
    height: 650,
  },
  alt:
    `You reach metube through the SSO proxy. Gatus, in the cloud, asks zond for /health/metube instead. zond runs on the same Docker network as metube, sends it a plain HTTP GET without logging in, and answers Gatus with 200 ok or 503.`,
  width: 1000,
  height: 400,
}

/** README "Quick start" and "Point your monitor at it", verbatim. */
const BLOCKS = {
  compose: `# compose.yml
services:
  zond:
    image: ghcr.io/spy4x/zond:latest
    restart: unless-stopped
    ports: ["8080:8080"]
    volumes: ["./zond.yml:/app/zond.yml:ro,z"]`,
  config: `# zond.yml
targets:
  - name: metube
    url: http://hl-metube:8081/`,
  command: `docker compose up -d && curl http://localhost:8080/health/metube   # ok`,
  gatus: `# Gatus
- name: Metube
  url: "https://zond.example.com/health/metube"
  conditions:
    - "[STATUS] == 200"`,
}

/** The problem diagram, stacked in one column below 640px and wide above. */
export function ProblemPicture(): JSX.Element {
  return (
    <section aria-labelledby="problem">
      <h2 id="problem" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        The problem, in one picture
      </h2>
      <figure class="mt-6">
        {/* Below 640px the wide diagram's labels shrink to about 5px, so a phone gets the same diagram stacked in one column at about its own size. The SVGs use dark-mode fills on a transparent ground, so they sit on a dark plate in both themes. */}
        <div
          data-theme="ink"
          class="dark mx-auto max-w-[800px] max-sm:max-w-[400px] rounded-xl border border-subtle bg-canvas p-2 sm:p-4"
        >
          <picture>
            <source
              media="(max-width: 639px)"
              srcset={DIAGRAM.narrow.src}
              width={DIAGRAM.narrow.width}
              height={DIAGRAM.narrow.height}
            />
            <img
              src={DIAGRAM.src}
              alt={DIAGRAM.alt}
              width={DIAGRAM.width}
              height={DIAGRAM.height}
              loading="lazy"
              decoding="async"
              class="block h-auto w-full"
            />
          </picture>
        </div>
        <figcaption class="mx-auto mt-4 max-w-2xl leading-relaxed text-muted">
          Put an SSO proxy such as Authelia or Authentik in front of your services, and an outside
          monitor like Gatus sees a <code>302</code>{" "}
          to the login page for every one of them. zond checks each service from beside it instead.
        </figcaption>
      </figure>
    </section>
  )
}

/** One copyable block: the text in a box that scrolls sideways on its own, and its copy button. */
function CodeBlock(
  { id, label, title, text, wrap, class: className }: {
    id: string
    label: string
    /** The copy button's tooltip and accessible name: what it copies. */
    title: string
    text: string
    /** Wraps a one-line command instead of scrolling it. */
    wrap?: boolean
    class?: string
  },
): JSX.Element {
  return (
    <div class={`min-w-0 rounded-lg border border-subtle bg-surface ${className ?? ``}`}>
      <div class="flex items-center justify-between gap-3 border-b border-subtle px-4 py-1">
        <span class="text-sm text-muted">{label}</span>
        <CopyButton
          textToCopy={text}
          text="Copy"
          aria-label={title}
          {...eventAttrs(`tool-install-copy`, { item: `zond` })}
        />
      </div>
      {/* The YAML keeps its indentation, so a long line scrolls inside the box on a phone; the box is focusable so a keyboard can scroll it. */}
      {wrap
        ? (
          <pre class="whitespace-pre-wrap break-words p-4 text-sm leading-relaxed text-foreground"><code id={id}>{text}</code></pre>
        )
        : (
          <pre
            tabIndex={0}
            role="region"
            aria-label={label}
            class="overflow-x-auto p-4 text-sm leading-relaxed text-foreground"
          ><code id={id}>{text}</code></pre>
        )}
    </div>
  )
}

/** The README's quick start and monitor configuration blocks. */
export function QuickStartBlocks(): JSX.Element {
  return (
    <section aria-labelledby="quick-start">
      <h2 id="quick-start" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        Quick start
      </h2>
      <p class="mt-3 max-w-2xl leading-relaxed text-muted">
        Add zond to the Compose file that runs your services, so it shares their network:
      </p>
      <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        The published <code>ghcr.io/spy4x/zond:latest</code>{" "}
        image on GHCR is from August 2026 (plain text only) and does not yet include{" "}
        <code>v1.2.0</code>'s JSON <code>latency_ms</code> answers. Build from the{" "}
        <code>v1.2.0</code> tag or <code>main</code>{" "}
        (<code>docker build .</code>) if you need per-target latency today.
      </p>
      <div class="mt-6 grid gap-4 lg:grid-cols-2">
        <CodeBlock
          id="zond-compose"
          label="compose.yml"
          title="Copy compose.yml"
          text={BLOCKS.compose}
        />
        <CodeBlock
          id="zond-config"
          label="zond.yml"
          title="Copy zond.yml"
          text={BLOCKS.config}
        />
        <CodeBlock
          id="zond-command"
          label="Start it and ask it"
          title="Copy the start command"
          text={BLOCKS.command}
          wrap
          class="lg:col-span-2"
        />
      </div>
      <div class="mt-12 grid gap-4 lg:grid-cols-2 lg:items-start">
        <div>
          <h3 class="text-xl font-semibold tracking-tight">Point your monitor at it</h3>
          <p class="mt-2 leading-relaxed text-muted">
            Then publish zond through your reverse proxy, outside the SSO, and point your monitor at
            it.
          </p>
        </div>
        <CodeBlock
          id="zond-gatus"
          label="Gatus"
          title="Copy the Gatus endpoint"
          text={BLOCKS.gatus}
        />
      </div>
    </section>
  )
}
