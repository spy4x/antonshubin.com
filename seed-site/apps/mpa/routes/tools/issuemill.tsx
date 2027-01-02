import { LINE_LINK } from "../../components/tool-frame/tool-hero.tsx"
import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { ISSUEMILL_WORDS } from "../../components/tools/issuemill-data.ts"
import { eventAttrs } from "../../content/analytics.ts"
import { requireOffer } from "../../content/home.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/issuemill`: the shared tool frame with the default middle and no repository or install
 * line, since its source is not public. The band says when you can run it yourself and sends "Have
 * me build it" to the Fractional CTO offer and issuemill.com.
 */
export default define.page(function IssuemillPage({ state }) {
  const offer = requireOffer(`cto-advisory-retainer`)
  const offerHref = `/catalog/${offer.slug}`
  return (
    <ToolFrame
      state={state}
      slug="issuemill"
      heroChildren={<p class="text-sm text-muted">{ISSUEMILL_WORDS.heroLine}</p>}
      bandYourself={<p class="mt-2 text-muted">{ISSUEMILL_WORDS.yourself}</p>}
      bandBuildLine={ISSUEMILL_WORDS.buildLine}
      bandBuildLinks={
        <>
          <a
            href={offerHref}
            {...eventAttrs(`cta`, { place: `band`, target: offerHref })}
            class={`${LINE_LINK} text-sm`}
          >
            {ISSUEMILL_WORDS.offerLink(offer.shortTitle)}
          </a>
          <a
            href="https://issuemill.com"
            {...eventAttrs(`outbound`, { to: `live`, item: `issuemill`, place: `band` })}
            class={`${LINE_LINK} text-sm`}
          >
            {ISSUEMILL_WORDS.site}
          </a>
        </>
      }
    />
  )
})
