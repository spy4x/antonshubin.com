import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { Workflow } from "../../components/tools/dotfiles-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/** `/tools/dotfiles`: a workflow, so the frame draws only the way back and the status around it. */
export default define.page(function DotfilesPage({ state }) {
  return (
    <ToolFrame state={state} slug="dotfiles">
      <Workflow name={toolEntry(`dotfiles`).name} />
    </ToolFrame>
  )
})
