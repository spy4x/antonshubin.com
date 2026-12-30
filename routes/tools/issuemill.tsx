import { define } from "../../lib/utils.ts"
import { catalogItem, catalogPath } from "../../lib/catalog.ts"
import { eventAttrs } from "../../lib/analytics.ts"
import { NotFound } from "../../components/NotFound.tsx"
import { FACT_LINK } from "../../components/FactCard.tsx"
import { ToolFrame } from "../../components/tool-frame/ToolFrame.tsx"
import { loadToolPage } from "../../components/tool-frame/tool-page.ts"
import { DefaultMiddle } from "../../components/tool-frame/DefaultMiddle.tsx"

// /tools/issuemill (#636): the frame with the default middle and the demo
// clip, but no repository or install line, since its source is not public. The
// band says when you can run it yourself and sends "Have me build it" to the
// Fractional CTO offer and issuemill.com.

const OFFER = catalogPath("cto-advisory-retainer")

export default define.page(async function IssuemillPage(ctx) {
  const data = await loadToolPage("issuemill")
  if (!data) return <NotFound pathname={ctx.url.pathname} />
  return (
    <ToolFrame
      data={data}
      currentPath={ctx.url.pathname}
      hero={{
        children: (
          <p class="text-sm text-graphite">
            I run it every day on my own projects. For a team, I set it up on
            your machine and your subscription.
          </p>
        ),
      }}
      band={{
        yourself: (
          <p class="mt-2 text-graphite">
            Not yet. The source will open under AGPL-3.0, free to run on your
            own server. It has no date yet.
          </p>
        ),
        buildLine:
          "I set up the same workflow on your team's repositories, with your rules and your budget.",
        buildLinks: (
          <>
            <a
              href={OFFER}
              {...eventAttrs("cta", { place: "band", target: OFFER })}
              class={FACT_LINK}
            >
              See the {catalogItem("cto-advisory-retainer").shortTitle} offer
            </a>
            <a
              href={data.tool.website}
              {...eventAttrs("outbound", {
                to: "live",
                item: "issuemill",
                place: "band",
              })}
              class={FACT_LINK}
            >
              issuemill.com
            </a>
          </>
        ),
      }}
      more={["dotfiles", "seed", "pursekin"]}
    >
      <DefaultMiddle data={data} />
    </ToolFrame>
  )
})
