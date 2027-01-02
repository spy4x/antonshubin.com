import type { JSX } from "preact"
import { IconArrowUpRight } from "@spy4x/preact-icons"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { eventAttrs } from "../../content/analytics.ts"
import { TOOL_WORDS, toolEntry, type ToolShot } from "../../content/tool-page.ts"
import CopyButton from "../../islands/copy-button.tsx"
import SeedAdminClip from "../../islands/seed-admin-clip.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import { NewTabHint } from "../new-tab-hint.tsx"
import { LINE_LINK } from "../tool-frame/tool-hero.tsx"
import { Block } from "../tool-frame/tool-middle.tsx"
import {
  SEED_ADMIN_VIDEO,
  SEED_DEMO_APP,
  SEED_SURFACES,
  SEED_TRY_LINKS,
  SEED_WORDS,
} from "./seed-data.ts"

const outbound = (to: string, place: `hero` | `body` | `card`) =>
  eventAttrs(`outbound`, { to, item: `seed`, place })

/**
 * A bordered block of commands with its own copy button (`tool-install-copy`). Each argument is its
 * own inline block, so a line breaks between arguments, never at a hyphen inside one.
 */
function Commands({ commands, copyName }: { commands: string; copyName: string }): JSX.Element {
  return (
    <div class="mt-2 flex items-start gap-3 rounded-lg border border-subtle bg-surface p-3">
      <pre class="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere text-sm"><code>
        {commands.split(/(\s)/).map((part, i) =>
          i % 2 ? part : <span key={i} class="inline-block">{part}</span>
        )}
      </code></pre>
      <CopyButton
        textToCopy={commands}
        text={SEED_WORDS.copy}
        aria-label={copyName}
        {...eventAttrs(`tool-install-copy`, { item: `seed` })}
      />
    </div>
  )
}

/** The labelled command that starts a product from Seed. */
function QuickStart({ id }: { id: string }): JSX.Element {
  return (
    <div data-quick-start>
      <p id={`${id}-label`} class="text-sm text-muted">{SEED_WORDS.quickStart}</p>
      <div role="group" aria-labelledby={`${id}-label`}>
        <Commands commands={SEED_WORDS.createCommand} copyName={SEED_WORDS.copyCreate} />
      </div>
    </div>
  )
}

/** The band's quick start, in place of an install line. */
export const SeedBandStart = (): JSX.Element => (
  <div class="mt-3">
    <QuickStart id="band-quick-start-seed" />
  </div>
)

/**
 * The lines under the hero's actions: the website, the quick start, and "The next commands", the
 * README's other start-up commands split where `init` asks for the project name.
 */
export function SeedStart(): JSX.Element {
  const website = toolEntry(`seed`).website!
  return (
    <div class="mt-4 space-y-4">
      <p class="text-sm text-muted">
        {SEED_WORDS.website}{" "}
        <a
          href={website}
          target="_blank"
          rel="noopener"
          data-seed-website
          {...outbound(`website`, `hero`)}
          class={`inline-flex min-h-11 items-center gap-1 ${TEXT_LINK}`}
        >
          {new URL(website).host}
          <IconArrowUpRight class="size-4 shrink-0" aria-hidden="true" />
          <NewTabHint />
        </a>
      </p>
      <QuickStart id="quick-start-seed" />
      <details data-seed-next>
        <summary class={`min-h-11 cursor-pointer content-center text-sm ${TEXT_LINK}`}>
          {SEED_WORDS.next}
        </summary>
        <Commands commands={SEED_WORDS.setupCommands} copyName={SEED_WORDS.copySetup} />
        <p class="mt-3 text-sm text-muted">
          <code>{SEED_WORDS.init}</code> {SEED_WORDS.afterInit} <code>{SEED_WORDS.envFile}</code>
          {" "}
          {SEED_WORDS.answer}
        </p>
        <Commands commands={SEED_WORDS.devCommand} copyName={SEED_WORDS.copyDev} />
        <p class="mt-3 text-sm text-muted">
          {SEED_WORDS.thenOpen} <code>{SEED_WORDS.localUrl}</code>.
        </p>
        <p class="text-sm">
          <a href={SEED_WORDS.docs.href} {...outbound(`github`, `hero`)} class={LINE_LINK}>
            {SEED_WORDS.docs.label}
          </a>
        </p>
      </details>
    </div>
  )
}

const CARD = `overflow-hidden rounded-xl border border-subtle bg-surface`

/**
 * "See it running": the app and the website, each one link to the real thing, and the admin panel
 * as a video, then the demo note. A surface link is named by its visible text in visible order, so
 * a voice-control user who says any of it reaches it; the shot's alt is left out of the name.
 */
function SeedRunning(): JSX.Element {
  return (
    <Block id="running" heading={SEED_WORDS.running}>
      <ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SEED_SURFACES.map((surface) => {
          const nameIds = [`host`, `title`, ...(surface.line ? [`line`] : []), `open`]
            .map((part) => `running-${surface.id}-${part}`)
          return (
            <li key={surface.id} class="min-w-0">
              <a
                href={surface.href}
                target="_blank"
                rel="noopener"
                aria-labelledby={nameIds.join(` `)}
                data-seed-surface={surface.to}
                {...outbound(surface.to, `body`)}
                class={`group flex h-full flex-col hover:border-border-strong ${CARD}`}
              >
                <img
                  src={`/img/tools/seed/${surface.shot}-720.webp`}
                  srcset={`/img/tools/seed/${surface.shot}-360.webp 360w, /img/tools/seed/${surface.shot}-720.webp 720w`}
                  sizes="(min-width: 1024px) 22rem, (min-width: 640px) 50vw, 100vw"
                  alt={surface.alt}
                  width={720}
                  height={450}
                  loading="lazy"
                  decoding="async"
                  class="block aspect-[16/10] w-full border-b border-subtle object-cover object-top"
                />
                <div class="flex flex-1 flex-col p-4">
                  <span id={`running-${surface.id}-host`} class="block truncate text-sm text-muted">
                    {new URL(surface.href).host}
                  </span>{" "}
                  <h3 id={`running-${surface.id}-title`} class="mt-1 text-lg font-semibold">
                    {surface.title}
                  </h3>{" "}
                  {surface.line && (
                    <p id={`running-${surface.id}-line`} class="mt-1 text-muted">{surface.line}</p>
                  )}{" "}
                  <span
                    id={`running-${surface.id}-open`}
                    class="mt-auto inline-flex items-center gap-1 pt-4 text-sm underline decoration-border-strong underline-offset-4 group-hover:decoration-current"
                  >
                    {surface.linkLabel}
                    <IconArrowUpRight class="size-4 shrink-0" aria-hidden="true" />
                    <NewTabHint />
                  </span>
                </div>
              </a>
            </li>
          )
        })}
        <li
          class="min-w-0 sm:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-1"
          data-seed-admin-video
        >
          <figure aria-labelledby="running-admin-title" class={`flex h-full flex-col ${CARD}`}>
            <div class="border-b border-subtle">
              <SeedAdminClip />
            </div>
            <figcaption class="p-4">
              <h3 id="running-admin-title" class="text-lg font-semibold">
                {SEED_ADMIN_VIDEO.title}
              </h3>
              <p class="mt-1 text-muted">{SEED_ADMIN_VIDEO.caption}</p>
            </figcaption>
          </figure>
        </li>
      </ul>
      <p data-seed-demo-note class="mt-4 max-w-2xl text-sm text-muted">{SEED_WORDS.demoNote}</p>
    </Block>
  )
}

/** A card's share of the six-column grid from 1024px, and the width its picture then has. */
const SPANS = {
  third: { class: `lg:col-span-2`, width: `20.5rem` },
  half: { class: `lg:col-span-3`, width: `31.5rem` },
  wide: { class: `lg:col-span-4`, width: `42rem` },
} as const

function Shot(
  { shot, sizes, class: className = `` }: { shot: ToolShot; sizes: string; class?: string },
): JSX.Element {
  return (
    <img
      src={shot.src}
      srcset={shot.srcset}
      sizes={shot.srcset ? sizes : undefined}
      alt={shot.alt}
      width={shot.width}
      height={shot.height}
      loading="lazy"
      decoding="async"
      class={`h-auto w-full ${className}`}
    />
  )
}

/** "See it running", then "What you get" with each card's picture and its link into the demo. */
export function SeedMiddle(): JSX.Element {
  return (
    <>
      <SeedRunning />
      <Block id="features" heading={TOOL_WORDS.features}>
        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {toolEntry(`seed`).features!.map((feature, i) => {
            const span = SPANS[feature.size!]
            const sizes = `(min-width: 1024px) ${span.width}, (min-width: 640px) 50vw, 100vw`
            const tryLink = SEED_TRY_LINKS[feature.title]
            return (
              <FeatureCard
                key={feature.title}
                id={`feature-${i + 1}`}
                title={feature.title}
                class={span.class}
                media={
                  <>
                    {feature.phoneShot && (
                      <Shot shot={feature.phoneShot} sizes="100vw" class="block sm:hidden" />
                    )}
                    <Shot
                      shot={feature.shot!}
                      sizes={sizes}
                      class={feature.phoneShot ? `hidden sm:block` : `block`}
                    />
                  </>
                }
              >
                {feature.text}
                {tryLink && (
                  <a
                    href={SEED_DEMO_APP}
                    target="_blank"
                    rel="noopener"
                    data-seed-try="demo-app"
                    {...outbound(`demo-app`, `card`)}
                    class={`mt-3 flex min-h-11 w-fit items-center gap-1 text-sm text-foreground ${TEXT_LINK}`}
                  >
                    {tryLink}
                    <IconArrowUpRight class="size-4 shrink-0" aria-hidden="true" />
                    <NewTabHint />
                  </a>
                )}
              </FeatureCard>
            )
          })}
        </div>
      </Block>
    </>
  )
}
