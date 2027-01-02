import { ToolInstallLine } from "../../components/tool-frame/tool-band.tsx"
import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { LibraryDetails, PaletteSlice } from "../../components/tools/preact-components-middle.tsx"
import { toolEntry } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/**
 * `/tools/preact-components`: the shared tool frame with its own middle — the
 * library's CommandPalette searching the library's own components on this page —
 * and its own column beside the facts card.
 */
export default define.page(function PreactComponentsPage({ state }) {
  const tool = toolEntry(`preact-components`)
  return (
    <ToolFrame
      state={state}
      slug="preact-components"
      heroChildren={
        <ToolInstallLine slug="preact-components" tool={tool} id="install-preact-components" />
      }
      beside={<LibraryDetails tool={tool} />}
    >
      <PaletteSlice tool={tool} />
    </ToolFrame>
  )
})
