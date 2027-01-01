import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { ConfigToCard, QuickStart, WhatItIsNot } from "../../components/tools/oko-middle.tsx"
import { define } from "../../utils.ts"

/**
 * `/tools/oko`: the shared tool frame around "From config to card", "What it is not" and the
 * README's quick start.
 */
export default define.page(function OkoPage({ state }) {
  return (
    <ToolFrame state={state} slug="oko">
      <ConfigToCard />
      <WhatItIsNot />
      <QuickStart />
    </ToolFrame>
  )
})
