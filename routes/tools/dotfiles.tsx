import { define } from "../../lib/utils.ts"
import { NotFound } from "../../components/NotFound.tsx"
import { FACT_LINK } from "../../components/fact-link.ts"
import { eventAttrs } from "../../lib/analytics.ts"
import { ToolFrame } from "../../components/tool-frame/ToolFrame.tsx"
import { loadToolPage } from "../../components/tool-frame/tool-page.ts"

const offer = "/catalog/cto-advisory-retainer#ai-development-workflow"
const row = "grid gap-8 lg:grid-cols-2 lg:gap-12"
const heading = "text-2xl sm:text-3xl text-parchment"

export default define.page(async function DotfilesPage(ctx) {
  const data = await loadToolPage("dotfiles")
  if (!data) return <NotFound pathname={ctx.url.pathname} />
  return (
    <ToolFrame data={data} currentPath={ctx.url.pathname}>
      <div class="text-graphite leading-relaxed">
        <div class={row}>
          <header>
            <h1 class="text-3xl sm:text-5xl text-parchment text-balance leading-tight">
              {data.tool.name}
            </h1>
            <p class="mt-5 text-parchment sm:text-lg leading-relaxed">
              AI agents write most of my code. A separate agent reviews every
              change. I set a daily budget and review the work myself every
              week.
            </p>
          </header>
          <section>
            <h2 class={heading}>How a change gets through</h2>
            <ol class="mt-5 list-decimal pl-5 space-y-4 marker:text-parchment">
              <li class="pl-2">
                <strong class="text-parchment">Written issue.</strong>{" "}
                I start with what needs to change and how we’ll know it works.
              </li>
              <li class="pl-2">
                <strong class="text-parchment">Failing test.</strong>{" "}
                For a bug fix, the coding agent first writes a test and watches
                it fail. That tells me the test can catch the bug.
              </li>
              <li class="pl-2">
                <strong class="text-parchment">Independent review.</strong>{" "}
                A separate reviewer agent checks the change against the issue.
                Once, an agent said its tests covered every case. The reviewer
                found two missing cases and rejected the change.
              </li>
              <li class="pl-2">
                <strong class="text-parchment">Automated checks.</strong>{" "}
                The project’s checks have to pass before the change can merge.
              </li>
            </ol>
          </section>
        </div>
        <div class={`${row} mt-8 pt-8 lg:mt-12 lg:pt-12 border-t border-rule`}>
          <section>
            <h2 class={heading}>Where my rules came from</h2>
            <p class="mt-5">
              One of my agents merged a stranger’s contribution under my name.
              I’d told it when to merge, but I’d left out whose work it could
              merge. Now it has to check the author and wait for my permission
              before acting on someone else’s contribution.
            </p>
          </section>
          <section>
            <h2 class={heading}>What I check every week</h2>
            <p class="mt-5">
              When the daily budget runs out, new runs stop. Agents already
              working finish their tasks.
            </p>
            <p class="mt-4">
              Every week I read the code and go through the agents’ sessions. I
              look for where they got stuck, what it cost and which rule or
              check I need to change.
            </p>
            <a
              href={offer}
              {...eventAttrs("cta", {
                place: "body",
                target: offer,
                item: data.tool.slug,
              })}
              class={`mt-4 inline-flex items-center min-h-11 sm:min-h-9 ${FACT_LINK}`}
            >
              See how I set this up for your team
            </a>
          </section>
        </div>
      </div>
    </ToolFrame>
  )
})
