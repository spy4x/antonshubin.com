import type { JSX } from "preact"
import { IconBriefcase, IconRocket, IconSearch, IconTarget } from "@spy4x/preact-icons"
import type { CatalogItem } from "../content/catalog.ts"

const ICONS = {
  target: IconTarget,
  search: IconSearch,
  rocket: IconRocket,
  briefcase: IconBriefcase,
}

/** The icon of one service. Decorative: the name next to it says which service it is. */
export function ServiceIcon(
  { name, class: className }: { name: CatalogItem["icon"]; class?: string },
): JSX.Element {
  const Icon = ICONS[name]
  return <Icon class={className} />
}
