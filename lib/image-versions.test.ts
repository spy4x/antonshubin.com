import { assertEquals } from "jsr:@std/assert@^1.0.0"
import type { VNode } from "preact"
import {
  isCurrentImageVersion,
  lockVersionedPicture,
  setImageVersions,
  versionedImage,
  versionedSrcset,
  versionPicture,
} from "./image-versions.ts"

const MAP = { "/img/a.webp": "aaa", "/img/b c.webp": "bbb" }

/** Runs `body` with `MAP` loaded and leaves no map behind. */
function withMap(body: () => void) {
  setImageVersions(MAP)
  try {
    body()
  } finally {
    setImageVersions({})
  }
}

const node = (type: string, props: Record<string, unknown>) =>
  ({ type, props }) as unknown as VNode

Deno.test("without a map every address stays as written", () => {
  assertEquals(versionedImage("/img/a.webp"), "/img/a.webp")
})

Deno.test("a known picture gets its version, percent-encoded or not", () =>
  withMap(() => {
    assertEquals(versionedImage("/img/a.webp"), "/img/a.webp?v=aaa")
    assertEquals(versionedImage("/img/b%20c.webp"), "/img/b%20c.webp?v=bbb")
  }))

Deno.test("other addresses are left alone", () =>
  withMap(() => {
    for (
      const path of [
        "/img/unknown.webp",
        "/img/%E0%A4%A.webp",
        "/img/a.webp?x=1",
        "/video/a.webp",
        "data:image/gif;base64,R0lGOD",
        "https://example.com/img/a.webp",
      ]
    ) assertEquals(versionedImage(path), path)
  }))

Deno.test("each srcset candidate is versioned on its own", () =>
  withMap(() => {
    assertEquals(
      versionedSrcset("/img/a.webp 640w, /img/unknown.webp 1280w"),
      "/img/a.webp?v=aaa 640w, /img/unknown.webp 1280w",
    )
    assertEquals(versionedSrcset(undefined), undefined)
  }))

Deno.test("a url's current version is the one its picture has now", () =>
  withMap(() => {
    const url = (path: string) => new URL(path, "https://example.com")
    assertEquals(isCurrentImageVersion(url("/img/a.webp?v=aaa")), true)
    assertEquals(isCurrentImageVersion(url("/img/b%20c.webp?v=bbb")), true)
    assertEquals(isCurrentImageVersion(url("/img/a.webp?v=old")), false)
    assertEquals(isCurrentImageVersion(url("/img/a.webp")), false)
    assertEquals(isCurrentImageVersion(url("/img/unknown.webp")), false)
  }))

Deno.test("the server hook versions img and source and locks them from Fresh", () =>
  withMap(() => {
    const img = node("img", { src: "/img/a.webp", srcset: undefined })
    versionPicture(img)
    assertEquals(img.props, {
      src: "/img/a.webp?v=aaa",
      srcset: undefined,
      "data-fresh-disable-lock": true,
    } as never)
    const source = node("source", { srcSet: "/img/a.webp 1x" })
    versionPicture(source)
    assertEquals(source.props, {
      srcSet: "/img/a.webp?v=aaa 1x",
      "data-fresh-disable-lock": true,
    } as never)
  }))

Deno.test("an unversioned picture keeps Fresh's cache key", () =>
  withMap(() => {
    const img = node("img", { src: "/img/unknown.webp" })
    versionPicture(img)
    assertEquals(img.props, { src: "/img/unknown.webp" } as never)
    const link = node("a", { src: "/img/a.webp" })
    versionPicture(link)
    assertEquals(link.props, { src: "/img/a.webp" } as never)
  }))

Deno.test("the client hook locks a picture that already carries a version", () => {
  const img = node("img", { src: "/img/a.webp?v=aaa" })
  lockVersionedPicture(img)
  assertEquals(img.props, {
    src: "/img/a.webp?v=aaa",
    "data-fresh-disable-lock": true,
  } as never)
  const source = node("source", { srcset: "/img/a.webp?v=aaa 1x" })
  lockVersionedPicture(source)
  assertEquals(
    (source.props as Record<string, unknown>)["data-fresh-disable-lock"],
    true,
  )
})
