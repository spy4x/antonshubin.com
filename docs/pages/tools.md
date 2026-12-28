# Tool pages

Every `/tools/<slug>` page is built on the shared frame in
`components/tool-frame/` (#454). The workflow at `/tools/dotfiles` keeps the
frame’s metadata and Tools link. It shows the status beside that link, then the
review steps, rules and budget, ending with the team setup link.

For products, the frame renders the top line and the claim `<h1>`, the hero clip
or still, the page's middle, the "Tool facts" card with "Use it if", "Skip it
if" and the story, the "Two ways to use it" band with the body's only Book, and
three "More tools" (`MORE_TOOLS` in `ToolMore.tsx`). A custom page is
`routes/tools/<slug>.tsx`, which Fresh matches before `[slug].tsx` (the page of
every other tool); it renders `ToolFrame` with its own middle as children. Demo
clips are in `static/video/tools/<slug>/`, copied from each tool's own
repository at the commit `lib/video-sources.ts` pins by `deno task pull:videos`
(docs/images.md "Videos"), and are served with byte ranges by
`lib/video-files.ts`. Like the hub, a tool page's response carries no
`modulepreload` `Link` header (`hasLateScripts()` in `lib/late-scripts.ts`,
#508), so its island scripts load after the HTML instead of beside the
stylesheet and the hero poster. Each page's events are listed in
docs/analytics.md "Tool pages". The shared checks are `assertToolFrame()` in
`test/tool-frame.ts` and `toolPageProblems()` in `test/tool-frame-browser.ts`.
The API is in docs/tools-registry.md "The tool frame".
