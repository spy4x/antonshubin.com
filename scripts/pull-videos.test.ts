import { assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { pullVideos } from "./pull-videos.ts"
import type { VideoSource } from "../lib/video-sources.ts"

const SOURCE: VideoSource = {
  slug: "demo-tool",
  repo: "demo-tool",
  commit: "0123456789abcdef0123456789abcdef01234567",
  files: { "demo.webm": "media/demo/demo.webm", "a.vtt": "media/demo/a.vtt" },
}

/** A fetch stub that answers each URL from `bodies`, 404 otherwise, and records the URLs. */
function stubFetch(bodies: Record<string, string>) {
  const urls: string[] = []
  const fetch = (input: string | URL | Request) => {
    const url = String(input)
    urls.push(url)
    const body = bodies[url]
    return Promise.resolve(
      body === undefined
        ? new Response("not found", { status: 404 })
        : new Response(body),
    )
  }
  return { urls, fetch: fetch as typeof globalThis.fetch }
}

const RAW = `https://raw.githubusercontent.com/spy4x/demo-tool/${SOURCE.commit}`

Deno.test("pullVideos copies each file from the repository at the pinned commit, then leaves matching files alone", async () => {
  const root = await Deno.makeTempDir()
  try {
    const stub = stubFetch({
      [`${RAW}/media/demo/demo.webm`]: "video bytes",
      [`${RAW}/media/demo/a.vtt`]: "WEBVTT",
    })
    const first = await pullVideos([SOURCE], root, stub.fetch)
    assertEquals(first.map((r) => r.status), ["written", "written"])
    assertEquals(
      await Deno.readTextFile(`${root}/demo-tool/demo.webm`),
      "video bytes",
    )
    assertEquals(await Deno.readTextFile(`${root}/demo-tool/a.vtt`), "WEBVTT")
    assertEquals(stub.urls, [
      `${RAW}/media/demo/demo.webm`,
      `${RAW}/media/demo/a.vtt`,
    ])

    const second = await pullVideos([SOURCE], root, stub.fetch)
    assertEquals(second.map((r) => r.status), ["unchanged", "unchanged"])
    const names = []
    for await (const entry of Deno.readDir(`${root}/demo-tool`)) {
      names.push(entry.name)
    }
    assertEquals(names.sort(), ["a.vtt", "demo.webm"])
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})

Deno.test("pullVideos writes through a .part file, so a failed write keeps the old clip", async () => {
  const root = await Deno.makeTempDir()
  try {
    await Deno.mkdir(`${root}/demo-tool/demo.webm.part`, { recursive: true })
    await Deno.writeTextFile(`${root}/demo-tool/demo.webm`, "old clip")
    const stub = stubFetch({
      [`${RAW}/media/demo/demo.webm`]: "new clip",
      [`${RAW}/media/demo/a.vtt`]: "WEBVTT",
    })
    await assertRejects(() => pullVideos([SOURCE], root, stub.fetch))
    assertEquals(
      await Deno.readTextFile(`${root}/demo-tool/demo.webm`),
      "old clip",
    )
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})

Deno.test("pullVideos rejects a file name that leaves the tool folder, before any fetch or write", async () => {
  const root = await Deno.makeTempDir()
  try {
    const stub = stubFetch({})
    for (
      const name of ["../x.webm", "sub/x.webm", "sub\\x.webm", "", ".", ".."]
    ) {
      const source = { ...SOURCE, files: { "a.vtt": "a.vtt", [name]: "x" } }
      await assertRejects(
        () => pullVideos([source], root, stub.fetch),
        Error,
        `demo-tool: ${JSON.stringify(name)} is not a plain file name`,
      )
    }
    assertEquals(stub.urls, [])
    assertEquals([...Deno.readDirSync(root)], [])
    assertEquals(
      [...Deno.readDirSync(`${root}/..`)].some((e) => e.name === "x.webm"),
      false,
    )
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})

Deno.test("pullVideos rejects a slug that leaves the root, and checks every source first", async () => {
  const root = await Deno.makeTempDir()
  try {
    const stub = stubFetch({})
    await assertRejects(
      () => pullVideos([SOURCE, { ...SOURCE, slug: ".." }], root, stub.fetch),
      Error,
      `..: ".." is not a plain file name`,
    )
    assertEquals(stub.urls, [])
    assertEquals([...Deno.readDirSync(root)], [])
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})

Deno.test("pullVideos accepts names that only contain dots", async () => {
  const root = await Deno.makeTempDir()
  try {
    const source = { ...SOURCE, files: { "..x.webm": "a", "a..b.webm": "b" } }
    const stub = stubFetch({ [`${RAW}/a`]: "A", [`${RAW}/b`]: "B" })
    const results = await pullVideos([source], root, stub.fetch)
    assertEquals(results.map((r) => r.status), ["written", "written"])
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})

Deno.test("pullVideos stops on a missing file and keeps the copy it has", async () => {
  const root = await Deno.makeTempDir()
  try {
    await Deno.mkdir(`${root}/demo-tool`)
    await Deno.writeTextFile(`${root}/demo-tool/demo.webm`, "old clip")
    const stub = stubFetch({})
    await assertRejects(
      () => pullVideos([SOURCE], root, stub.fetch),
      Error,
      `${RAW}/media/demo/demo.webm answered 404`,
    )
    assertEquals(
      await Deno.readTextFile(`${root}/demo-tool/demo.webm`),
      "old clip",
    )
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})
