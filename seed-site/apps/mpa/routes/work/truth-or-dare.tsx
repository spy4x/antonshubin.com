import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { CaseGallery, WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import { DareChatMap } from "../../components/darechat-map.tsx"
import { requireProject } from "../../content/projects.ts"
import { define } from "../../utils.ts"

/**
 * `/work/truth-or-dare`: the case frame with "One backend for every app", a map of DareChat's
 * parts where a picked flow lights the boxes it uses, then the other screenshots and "What I
 * built".
 */
export default define.page(function TruthOrDarePage({ state }) {
  const project = requireProject(`truth-or-dare`)
  return (
    <CaseFrame state={state} project={project}>
      <DareChatMap item="truth-or-dare" />
      <CaseGallery project={project} />
      <WhatIBuilt project={project} />
    </CaseFrame>
  )
})
