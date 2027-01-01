import { ToolInstallLine } from "../../components/tool-frame/tool-band.tsx"
import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { SameFile, Tested } from "../../components/tools/caldav-tasks-web-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { withLiveVersion } from "../../content/tools-live.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/caldav-tasks-web`: the shared tool frame with the docker pull line in the hero around
 * "Same file, two apps" (a Tasks.org task file with its fields lit one at a time) and "What was
 * tested". What it does sits in the frame's "Where it stands" (the entry's `works`).
 */
export default define.page(function CaldavTasksWebPage({ state }) {
  const base = toolEntry(`caldav-tasks-web`)
  const live = state.toolsLive()
  const tool = base.install
    ? withLiveVersion(`caldav-tasks-web`, { ...base, install: base.install }, live)
    : base
  return (
    <ToolFrame
      state={state}
      slug="caldav-tasks-web"
      heroChildren={
        <ToolInstallLine slug="caldav-tasks-web" tool={tool} id="install-caldav-tasks-web" />
      }
    >
      <SameFile />
      <Tested />
    </ToolFrame>
  )
})
