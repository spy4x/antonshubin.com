/**
 * A picture's address carries its own content version, `/img/x.webp?v=<hash>`,
 * so a deploy that leaves it unchanged leaves it cached (#1122,
 * docs/cache-control.md "Picture versions"). No file access and no map of its
 * own: the server loads one with {@link setImageVersions}; islands never do,
 * they get versioned addresses as props.
 */
import type { VNode } from "preact"

let versions: Record<string, string> = {}

export function setImageVersions(map: Record<string, string>): void {
  versions = map
}

/** The version of the picture at `pathname` (percent-encoded or not). */
function versionOf(pathname: string): string | undefined {
  let key: string
  try {
    key = decodeURIComponent(pathname)
  } catch {
    return undefined
  }
  return Object.hasOwn(versions, key) ? versions[key] : undefined
}

/** `path` with its version; unchanged when it has a query or is not a known `/img/` file. */
export function versionedImage(path: string): string {
  if (!path.startsWith("/img/") || path.includes("?")) return path
  const version = versionOf(path)
  return version ? `${path}?v=${version}` : path
}

/** {@link versionedImage} on every candidate of a `srcset`. */
export function versionedSrcset(srcset: string): string
export function versionedSrcset(srcset: string | undefined): string | undefined
export function versionedSrcset(
  srcset: string | undefined,
): string | undefined {
  return srcset?.replace(
    /(^\s*|,\s*)([^\s,]+)/g,
    (_, before, url) => before + versionedImage(url),
  )
}

/** True when `url` asks for the picture's version as this build has it. */
export function isCurrentImageVersion(url: URL): boolean {
  const asked = url.searchParams.get("v")
  return asked !== null && asked === versionOf(url.pathname)
}

const PICTURE_PROPS = ["src", "srcset", "srcSet"]

/**
 * Preact vnode hook, client side: stops Fresh from adding its build id to a
 * picture that already carries a version, which would fetch it a second time
 * under another address (#593).
 */
export function lockVersionedPicture(vnode: VNode): void {
  if (vnode.type !== "img" && vnode.type !== "source") return
  const props = vnode.props as Record<string, unknown>
  const versioned = PICTURE_PROPS.some((name) => {
    const value = props[name]
    return typeof value === "string" && /\/img\/[^\s,?]+\?v=/.test(value)
  })
  if (versioned) props["data-fresh-disable-lock"] = true
}

/** Preact vnode hook, server side: versions an `img` or `source`, then locks it. */
export function versionPicture(vnode: VNode): void {
  if (vnode.type !== "img" && vnode.type !== "source") return
  const props = vnode.props as Record<string, unknown>
  for (const name of PICTURE_PROPS) {
    const value = props[name]
    if (typeof value !== "string") continue
    props[name] = name === "src"
      ? versionedImage(value)
      : versionedSrcset(value)
  }
  lockVersionedPicture(vnode)
}
