// deno-lint-ignore-file ui-text/no-literal
import type { ComponentChildren, JSX } from "preact"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { eventAttrs } from "../../content/analytics.ts"
import type { ToolEntry } from "../../content/tool-page.ts"
import CopyButton from "../../islands/copy-button.tsx"
import MigTryCalendar from "../../islands/mig-try-calendar.tsx"
import { TEXT_LINK } from "../home-section.tsx"

/** The README's `compose.yml`, with the image pinned to `version`. */
export function composeFile(version: string): string {
  return `# compose.yml
services:
  mig:
    image: antonshubin/mig:${version}
    restart: unless-stopped
    ports: ["8080:8080"]
    volumes: ["./data:/data:z"]
    env_file: .env`
}

/** The README's iframe snippet. */
export const EMBED_SNIPPET =
  `<iframe src="https://meet.example.com/embed?theme=dark" title="Book a meeting"
  style="width:100%;max-width:36rem;border:0"></iframe>`

/**
 * A block of code that scrolls sideways inside its own focusable region, with a copy button
 * (`tool-install-copy`) beside it.
 */
function CodeBox(
  { id, label, name, title, code }: {
    id: string
    label?: string
    name: string
    title: string
    code: string
  },
): JSX.Element {
  return (
    <div data-code-box class="min-w-0">
      {label && <p id={`${id}-label`} class="text-sm text-muted">{label}</p>}
      <div
        class={`${
          label ? `mt-2 ` : ``
        }flex items-start gap-3 rounded-lg border border-subtle bg-surface py-2.5 pl-3 pr-3`}
      >
        <div
          role="region"
          aria-labelledby={label ? `${id}-label` : undefined}
          aria-label={label ? undefined : name}
          tabIndex={0}
          class="min-w-0 flex-1 overflow-x-auto"
        >
          <pre class="py-1.5 text-sm leading-relaxed text-foreground"><code id={id}>{code}</code></pre>
        </div>
        <CopyButton
          textToCopy={code}
          text="Copy"
          aria-label={title}
          class="shrink-0"
          {...eventAttrs(`tool-install-copy`, { item: `mig` })}
        />
      </div>
    </div>
  )
}

/** The hero's quick start under the actions: the README's compose file, pinned to `version`. */
export function ComposeQuickStart({ version }: { version: string }): JSX.Element {
  return (
    <CodeBox
      id="mig-compose"
      label="Run it with Docker Compose"
      name="compose.yml"
      title="Copy compose.yml"
      code={composeFile(version)}
    />
  )
}

/**
 * "Try it here": the real booking calendar, loaded in place on a press. Renders nothing while
 * `SCHEDULE_URL` is unset.
 */
export function TryItHere({ scheduleUrl }: { scheduleUrl?: string }): JSX.Element | null {
  if (!scheduleUrl) return null
  return (
    <section aria-labelledby="try" data-mig-try-section class="max-w-6xl">
      <h2 id="try" class="text-2xl font-semibold tracking-tight sm:text-3xl">Try it here</h2>
      <p class="mt-4">
        This is my real booking page, the same one the Book buttons on this site open. Book only if
        you want to talk.
      </p>
      <div class="mt-6 flex flex-col items-start gap-4">
        <MigTryCalendar scheduleUrl={scheduleUrl} />
      </div>
    </section>
  )
}

/** The README's words set as code inside a reason. */
const CODE_WORDS = /(\bcat\b|\.ics\b|\/embed\b)/

function withCode(text: string): ComponentChildren {
  return text.split(CODE_WORDS).map((part, i) =>
    i % 2 ? <code key={i} class="text-foreground">{part}</code> : part
  )
}

/** "Why mig": the entry's six reasons as `FeatureCard`s, with the email screenshot spanning two columns. */
export function WhyMig({ tool }: { tool: ToolEntry }): JSX.Element | null {
  if (!tool.features?.length) return null
  return (
    <section aria-labelledby="why">
      <h2 id="why" class="text-2xl font-semibold tracking-tight sm:text-3xl">Why mig</h2>
      <div data-mig-why class="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
        {tool.features.map((f, i) => (
          <FeatureCard
            key={f.title}
            id={`why-${i + 1}`}
            title={f.title}
            class={f.shot ? `sm:col-span-2 lg:col-span-4 lg:row-span-2` : `lg:col-span-2`}
            media={f.shot && (
              <img
                src={f.shot.src}
                srcset={f.shot.srcset}
                sizes="(min-width: 1024px) 42rem, 100vw"
                alt={f.shot.alt}
                width={f.shot.width}
                height={f.shot.height}
                loading="lazy"
                decoding="async"
                class="block h-auto w-full"
              />
            )}
          >
            {withCode(f.text)}
          </FeatureCard>
        ))}
      </div>
    </section>
  )
}

/** "Embed it": the README's iframe snippet and what the frame posts to its host page. */
export function EmbedIt(): JSX.Element {
  return (
    <section aria-labelledby="embed" class="max-w-6xl">
      <h2 id="embed" class="text-2xl font-semibold tracking-tight sm:text-3xl">Embed it</h2>
      <div class="mt-4">
        <CodeBox
          id="mig-embed"
          name="Embed code"
          title="Copy the embed code"
          code={EMBED_SNIPPET}
        />
      </div>
      <p class="mt-4 max-w-2xl text-muted">
        The frame posts its height as its content changes and a message once when a visitor books,
        so the host page can resize the iframe and count booked calls.
      </p>
    </section>
  )
}

/** Where what is not built yet lives. */
export function OpenIssues({ repo }: { repo?: string }): JSX.Element | null {
  if (!repo) return null
  return (
    <p data-not-yet class="text-muted">
      What is not built yet is on the{" "}
      <a
        href={`https://github.com/${repo}/issues`}
        {...eventAttrs(`outbound`, { to: `issues`, item: `mig`, place: `body` })}
        class={TEXT_LINK}
      >
        open issues
      </a>.
    </p>
  )
}
