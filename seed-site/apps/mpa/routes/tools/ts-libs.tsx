import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import {
  PackagePicker,
  Reasons,
  RunExample,
  type TsLibsUse,
  WhereIUseIt,
} from "../../components/tools/ts-libs-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/** The projects that import ts-libs today, counted from each file the link opens. */
const USES: TsLibsUse[] = [
  {
    text: `Seed, my SaaS starter, imports ten of the packages.`,
    proof: {
      label: `Seed's imports in deno.jsonc`,
      href: `https://github.com/spy4x/seed/blob/main/deno.jsonc`,
    },
  },
  {
    text: `My meeting scheduler mig imports seven of them.`,
    proof: {
      label: `mig's imports in deno.json`,
      href: `https://github.com/spy4x/mig/blob/main/deno.json`,
    },
  },
  {
    text: `This site imports seven of them.`,
    proof: {
      label: `This site's imports in deno.json`,
      href: `https://github.com/spy4x/antonshubin.com/blob/main/deno.json`,
    },
  },
]

/**
 * `/tools/ts-libs`: the shared tool frame with the README example as the clip, its quick start
 * under the hero and in the band, and a middle that lets the visitor open any package's own
 * example without leaving.
 */
export default define.page(function TsLibsPage({ state }) {
  const tool = toolEntry(`ts-libs`)
  const repo = tool.repo ? `https://github.com/${tool.repo}` : undefined
  return (
    <ToolFrame
      state={state}
      slug="ts-libs"
      heroAction={tool.registryUrl
        ? {
          label: `See the packages on JSR`,
          href: tool.registryUrl,
          to: `registry`,
        }
        : null}
      heroChildren={repo && <RunExample id="run-example-hero" repo={repo} />}
      bandInstall={repo && (
        <div class="mt-4">
          <RunExample id="run-example-band" repo={repo} />
        </div>
      )}
    >
      <PackagePicker />
      <Reasons />
      <WhereIUseIt uses={USES} />
    </ToolFrame>
  )
})
