import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { stub } from "@std/testing/mock"
import { App } from "@spy4x/preact-server"
import { handler as toolMedia } from "./routes/video/tools/[tool]/[file].ts"
import type { State } from "./utils.ts"
import { videoFiles, type VideoFolder } from "./video-files.ts"

const PRESENT: VideoFolder = {
  name: `testdata/video/`,
  paths: [`./testdata/elsewhere/`, `./testdata/video/`],
}
const MISSING: VideoFolder = { name: `testdata/deleted/`, paths: [`./testdata/deleted/`] }
const FILES = { "clip.webm": PRESENT, "demo.webm": MISSING, "demo.mp4": MISSING }

const request = (name: string) => new Request(`https://example.com/video/${name}`)

describe(`videoFiles`, () => {
  it(`serves a file from the first of its folder's paths that exists`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.status).toBe(200)
    expect(await response?.text()).toBe(`not a real video\n`)
  })

  it(`caches a served video for a week, then revalidates it`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.headers.get(`cache-control`)).toBe(`public, max-age=604800, must-revalidate`)
    await response?.body?.cancel()
  })

  it(`answers 404, not an error, for a listed file missing from a present folder`, async () => {
    const serve = videoFiles({ ...FILES, "gone.webm": PRESENT }, import.meta.url)
    expect(await serve(request(`gone.webm`), `gone.webm`)).toBeUndefined()
  })

  it(`skips a path that is a file, since only a directory holds videos`, async () => {
    const folder: VideoFolder = {
      name: `testdata/video/`,
      paths: [`./video-files.ts`, `./testdata/video/`],
    }
    const serve = videoFiles({ "clip.webm": folder }, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.status).toBe(200)
    expect(await response?.text()).toBe(`not a real video\n`)
  })

  it(`answers 404 for the files of a missing folder, with one warning`, async () => {
    using warn = stub(console, `warn`)
    const serve = videoFiles(FILES, import.meta.url)
    expect(await serve(request(`demo.webm`), `demo.webm`)).toBeUndefined()
    expect(await serve(request(`demo.mp4`), `demo.mp4`)).toBeUndefined()
    expect(warn.calls.map((call) => call.args[0])).toEqual([
      `testdata/deleted/ is missing: its videos answer 404`,
    ])
    expect((await serve(request(`clip.webm`), `clip.webm`))?.status).toBe(200)
  })

  it(`answers 404 for a name it does not list, such as a path out of the folder`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    expect(await serve(request(`x`), `../video-files.ts`)).toBeUndefined()
    expect(await serve(request(`x`), `toString`)).toBeUndefined()
  })
})

const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

describe("published tool media", () => {
  const serve = new App<State>().get("/video/tools/:tool/:file", toolMedia.GET!).handler()
  const get = (path: string, headers?: HeadersInit) =>
    serve(new Request(`https://example.com/video/tools/${path}`, { headers }), info)

  it("serves each tool's demos, captions and posters and Seed's admin clip", async () => {
    const tools = [
      "caldav-mcp",
      "caldav-tasks-web",
      "dotfiles",
      "issuemill",
      "mig",
      "oko",
      "preact-components",
      "pursekin",
      "rostok",
      "seed",
      "ts-libs",
      "zond",
    ]
    const posters = {
      "poster.webp": "image/webp",
      "poster-640.webp": "image/webp",
    }
    const files = {
      ...posters,
      "demo.mp4": "video/mp4",
      "demo.webm": "video/webm",
      "captions.vtt": "text/vtt",
    }
    const admin = {
      "admin-panel.mp4": "video/mp4",
      "admin-panel.webm": "video/webm",
      "admin-panel-poster-1920.webp": "image/webp",
    }
    for (const tool of tools) {
      const published = tool === "pursekin"
        ? posters
        : tool === "seed"
        ? { ...files, ...admin }
        : files
      for (const [file, type] of Object.entries(published)) {
        const path = `${tool}/${file}`
        const response = await get(path)
        await response.body?.cancel()
        expect([path, response.status, response.headers.get("content-type")?.split(";")[0]])
          .toEqual([path, 200, type])
        const { size } = await Deno.stat(new URL(`./media/tools/${path}`, import.meta.url))
        expect(size).toBeGreaterThan(0)
        expect(response.headers.get("content-length")).toBe(String(size))
      }
    }
  })

  it("lets a player seek into either video format", async () => {
    for (
      const path of [
        "issuemill/demo.mp4",
        "issuemill/demo.webm",
        "seed/admin-panel.mp4",
        "zond/demo.webm",
      ]
    ) {
      const response = await get(path, { range: "bytes=32-63" })
      const bytes = await response.bytes()
      expect(response.status).toBe(206)
      const file = await Deno.readFile(new URL(`./media/tools/${path}`, import.meta.url))
      expect(response.headers.get("content-range")).toBe(`bytes 32-63/${file.length}`)
      expect(bytes).toEqual(file.slice(32, 64))
    }
  })

  it("answers 404 for unknown tools and unpublished files", async () => {
    for (
      const path of [
        "ringmaster/demo.mp4",
        "pursekin/demo.mp4",
        "pursekin/demo.webm",
        "pursekin/captions.vtt",
        "unknown/demo.mp4",
        "seed/other.mp4",
        "oko/admin-panel.mp4",
        "seed/toString",
      ]
    ) {
      const response = await get(path)
      await response.body?.cancel()
      expect([path, response.status]).toEqual([path, 404])
    }
  })
})
