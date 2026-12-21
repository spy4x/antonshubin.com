import type { JSX } from "preact"
import { type Project, projectScreenshots } from "../content/projects.ts"

/**
 * The picture in a highlight card's 16:10 frame: the card image, a phone screenshot centred on the
 * panel, or the logo when a project has no card image. Only `/work`'s first card loads eagerly,
 * and none asks for high priority.
 */
export function CardPicture(
  { project, eager }: { project: Project; eager: boolean },
): JSX.Element {
  const image = project.cardImage
  const alt = projectScreenshots(project)[0]?.alt ?? ``
  return (
    <div class="flex aspect-[16/10] items-center justify-center overflow-hidden bg-surface dark:bg-white/[0.04]">
      {image
        ? (
          <img
            src={image.src}
            alt={alt}
            width={image.width}
            height={image.height}
            loading={eager ? `eager` : `lazy`}
            decoding="async"
            class={image.width > image.height
              ? `h-full w-full object-cover object-top`
              : `h-full w-auto`}
          />
        )
        : project.logoImageURL && (
          <img
            src={project.logoImageURL}
            alt=""
            aria-hidden="true"
            width={96}
            height={96}
            loading={eager ? `eager` : `lazy`}
            class={`size-24 object-contain ${project.logoPlate ? `rounded-lg bg-white p-2` : ``}${
              project.logoOnDark ? `rounded-lg bg-foreground p-2 dark:bg-transparent` : ``
            }`}
          />
        )}
    </div>
  )
}
