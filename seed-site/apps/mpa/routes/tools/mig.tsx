import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import {
  ComposeQuickStart,
  EmbedIt,
  OpenIssues,
  TryItHere,
  WhyMig,
} from "../../components/tools/mig-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { withLiveVersion } from "../../content/tools-live.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/mig`: the shared tool frame around mig's own middle. The hero carries the booking clip
 * and the README's compose file; the middle offers the press-to-load calendar, the README's six
 * reasons and the embed snippet.
 */
export default define.page(function MigPage({ state }) {
  const base = toolEntry(`mig`)
  const live = state.toolsLive()
  const tool = base.install
    ? withLiveVersion(`mig`, { ...base, install: base.install }, live)
    : base
  const version = tool.version ?? `latest`
  return (
    <ToolFrame
      state={state}
      slug="mig"
      heroChildren={<ComposeQuickStart version={version} />}
    >
      <TryItHere scheduleUrl={state.scheduleUrl} />
      <WhyMig tool={tool} />
      <EmbedIt />
      <OpenIssues repo={tool.repo} />
    </ToolFrame>
  )
})
