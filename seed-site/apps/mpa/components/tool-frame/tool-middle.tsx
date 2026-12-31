import type { ComponentChildren, JSX } from "preact"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { heroShot, TOOL_WORDS, type ToolEntry, toolText } from "../../content/tool-page.ts"
import { LINE_LINK } from "./tool-hero.tsx"

/** One titled block of the page's middle. */
export function Block(
  { id, heading, children, class: className }: {
    id: string
    heading: string
    children: ComponentChildren
    class?: string
  },
): JSX.Element {
  return (
    <section aria-labelledby={id} class={className}>
      <h2 id={id} class="text-2xl font-semibold tracking-tight">{heading}</h2>
      {children}
    </section>
  )
}

/**
 * "What you get", else "What it is"; live proof, the screenshots the hero does not show and how
 * the tool fits with the other repositories. A block without data is left out.
 */
export function ToolMiddle({ tool }: { tool: ToolEntry }): JSX.Element {
  const hero = heroShot(tool)
  const shots = tool.screenshots?.filter((shot) => shot !== hero) ?? []
  const { about } = toolText(tool)
  return (
    <>
      {tool.features && (
        <Block id="features" heading={TOOL_WORDS.features}>
          <div class="mt-6 grid gap-4 sm:grid-cols-2">
            {tool.features.map((feature, i) => (
              <FeatureCard key={feature.title} id={`feature-${i + 1}`} title={feature.title}>
                {feature.text}
              </FeatureCard>
            ))}
          </div>
        </Block>
      )}
      {!tool.features && !tool.lede && about && (
        <Block id="what" heading={TOOL_WORDS.about} class="max-w-2xl">
          <p class="mt-3 leading-relaxed text-muted">{about}</p>
        </Block>
      )}
      {tool.proofLinks && (
        <Block id="proof" heading={TOOL_WORDS.proof}>
          <ul class="mt-3">
            {tool.proofLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} class={LINE_LINK}>{link.label}</a>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {shots.length > 0 && (
        <Block id="screenshots" heading={TOOL_WORDS.screenshots}>
          <ul class="mt-4 grid gap-4 sm:grid-cols-2">
            {shots.map((shot) => (
              <li key={shot.src}>
                <img
                  src={shot.src}
                  srcset={shot.srcset}
                  sizes={shot.srcset
                    ? `(min-width: 1024px) 34rem, (min-width: 640px) 50vw, 100vw`
                    : undefined}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  loading="lazy"
                  decoding="async"
                  class="block h-auto w-full rounded-lg border border-subtle"
                />
              </li>
            ))}
          </ul>
        </Block>
      )}
      {tool.fits && (
        <Block id="fits" heading={TOOL_WORDS.fits} class="max-w-2xl">
          <ul class="mt-4 space-y-3">
            {tool.fits.map((fit) => (
              <li key={fit.text} class="border-s-2 border-border-strong ps-4">
                <span class="text-xs uppercase tracking-wider text-muted">{TOOL_WORDS.today}</span>
                <p>
                  <a href={fit.href} class={LINE_LINK}>{fit.text}</a>
                </p>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  )
}
