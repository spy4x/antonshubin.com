import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { SeedBandStart, SeedMiddle, SeedStart } from "../../components/tools/seed-middle.tsx"
import { define } from "../../utils.ts"

/**
 * `/tools/seed`: the shared tool frame with the website, the quick start and its next commands under
 * the hero's actions, then "See it running" and "What you get" with links into the demo.
 */
export default define.page(function SeedPage({ state }) {
  return (
    <ToolFrame
      state={state}
      slug="seed"
      heroChildren={<SeedStart />}
      bandInstall={<SeedBandStart />}
    >
      <SeedMiddle />
    </ToolFrame>
  )
})
