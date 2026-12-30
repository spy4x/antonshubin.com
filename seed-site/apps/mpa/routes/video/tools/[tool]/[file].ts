import { HttpError } from "@spy4x/preact-server"
import { define } from "../../../../utils.ts"
import { videoFiles, type VideoFolder } from "../../../../video-files.ts"

// Relative to routes/video/tools/[tool]/ in source and dist/server/assets/ in the build.
const folder: VideoFolder = {
  name: "media/tools/",
  paths: ["../../../../media/tools/", "../../../media/tools/"],
}
const tools = [
  "caldav-mcp",
  "caldav-tasks-web",
  "dotfiles",
  "issuemill",
  "mig",
  "oko",
  "preact-components",
  "rostok",
  "seed",
  "ts-libs",
  "zond",
]
const demos = ["demo.mp4", "demo.webm", "captions.vtt", "poster.webp", "poster-640.webp"]
const paths = [
  ...tools.flatMap((tool) => demos.map((file) => `${tool}/${file}`)),
  "pursekin/poster.webp",
  "pursekin/poster-640.webp",
  "seed/admin-panel.mp4",
  "seed/admin-panel.webm",
  "seed/admin-panel-poster-1920.webp",
]
const serve = videoFiles(Object.fromEntries(paths.map((path) => [path, folder])), import.meta.url)

export const handler = define.handlers({
  async GET(ctx) {
    const response = await serve(ctx.req, `${ctx.params.tool}/${ctx.params.file}`)
    if (!response) throw new HttpError(404)
    // @spy4x/server/static treats WebVTT as a generic binary file.
    if (ctx.params.file === "captions.vtt") response.headers.set("content-type", "text/vtt")
    return response
  },
})
