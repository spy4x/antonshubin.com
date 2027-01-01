import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import {
  AnswerShape,
  DesktopConfig,
  ToolReference,
} from "../../components/tools/caldav-mcp-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/caldav-mcp`: the shared tool frame around the tool reference with its permission switch,
 * the query_todos answer shape, and the Claude Desktop quick start.
 */
export default define.page(function CaldavMcpPage({ state }) {
  return (
    <ToolFrame state={state} slug="caldav-mcp">
      <ToolReference summary={toolEntry(`caldav-mcp`).summary} />
      <AnswerShape />
      <DesktopConfig />
    </ToolFrame>
  )
})
