import { ToolInstallLine } from "../../components/tool-frame/tool-band.tsx"
import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { RostokCatalog, ThreeCommands, WhatYouGet } from "../../components/tools/rostok-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/rostok`: the shared tool frame with the binary installer line first on phones, and
 * rostok's own middle: the three quick-start commands, the whole catalog and the project tree.
 */
export default define.page(function RostokPage({ state }) {
  const tool = toolEntry(`rostok`)
  const version = tool.version!
  return (
    <ToolFrame
      state={state}
      slug="rostok"
      heroLineFirst
      bandInstallMethod="Deno"
      heroChildren={
        <ToolInstallLine
          slug="rostok"
          tool={tool}
          id="install-rostok"
          class="mt-0"
          method="the binary installer"
          registry="GitHub (Linux and macOS, no Deno required)"
          version={version}
          install={`curl -fsSL https://raw.githubusercontent.com/spy4x/rostok/main/install.sh | sh -s -- ${version}`}
        />
      }
    >
      <ThreeCommands />
      <RostokCatalog />
      <WhatYouGet />
    </ToolFrame>
  )
})
