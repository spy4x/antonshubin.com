import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { CaseGallery, WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import { SameFounder } from "../../components/case-frame/same-founder.tsx"
import { ProjectReviews } from "../../components/project-reviews.tsx"
import { requireProject } from "../../content/projects.ts"
import { projectTestimonials } from "../../content/testimonials.ts"
import { define } from "../../utils.ts"

/**
 * `/work/connectful`: both of the founder's reviews come first, in full, then the link to
 * Corecircle, her next product, then the other screenshots and "What I built".
 */
export default define.page(function ConnectfulPage({ state }) {
  const project = requireProject(`connectful`)
  return (
    <CaseFrame state={state} project={project} ownReviews>
      <ProjectReviews project={project} reviews={projectTestimonials(project.slug)} />
      <SameFounder project={project} />
      <CaseGallery project={project} />
      <WhatIBuilt project={project} />
    </CaseFrame>
  )
})
