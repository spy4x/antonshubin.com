import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { AskZond } from "../../components/tools/ask-zond.tsx"
import { ProblemPicture, QuickStartBlocks } from "../../components/tools/zond-middle.tsx"
import { define } from "../../utils.ts"

/**
 * `/tools/zond`: the shared tool frame around zond's diagram, the "Ask zond" simulator and the
 * README's quick start.
 */
export default define.page(function ZondPage({ state }) {
  return (
    <ToolFrame state={state} slug="zond">
      <ProblemPicture />
      <AskZond />
      <QuickStartBlocks />
    </ToolFrame>
  )
})
