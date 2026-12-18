// #765: the site sets type in Geist since #656, and a blog chart that still
// names IBM Plex draws in whatever font the reader's machine falls back to.
// #951: the site serves blog SVGs from its own origin, so one opened at its
// address could run script or load another file.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const root = new URL("../", import.meta.url)

/** Every .svg under `dir`, as root-relative paths. */
async function svgs(dir: string): Promise<string[]> {
  const found: string[] = []
  for await (const entry of Deno.readDir(new URL(`${dir}/`, root))) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory) found.push(...await svgs(path))
    else if (entry.name.endsWith(".svg")) found.push(path)
  }
  return found
}

Deno.test("no blog SVG names IBM Plex", async () => {
  const files = await svgs("static/img/blog")
  // The walk reached the charts, so an empty result cannot pass silently.
  assert(files.length >= 6, `found only ${files.length} SVGs`)
  const plex: string[] = []
  for (const file of files) {
    if (/Plex/i.test(await Deno.readTextFile(new URL(file, root)))) {
      plex.push(file)
    }
  }
  assertEquals(plex, [])
})

/**
 * What a blog SVG must not hold, with the rule's name: Seed's cover deny-list
 * (`checkCoverSvg`) without its `<text` rule, since charts here draw text. An
 * element may carry a namespace prefix (`<h:script>`).
 */
const FORBIDDEN: [RegExp, string][] = [
  [/<([\w.-]+:)?script/i, "no <script"],
  [/[\s"'/:]on[a-z]+\s*=/i, "no on… event attribute"],
  [/<([\w.-]+:)?foreignObject/i, "no <foreignObject"],
  [/<([\w.-]+:)?image/i, "no <image"],
  [/javascript:/i, "no javascript:"],
  [/href\s*=(?!\s*["']?#)/i, "no href that does not start with #"],
  [/url\((?!\s*["']?#)/i, "no url( that does not point to #…"],
  // `<set attributeName="href" to="https://…">` swaps in an outside file.
  [/attributeName\s*=\s*["']?([\w.-]+:)?href/i, "no animated href"],
  [/@import/i, "no @import"],
  [/<([\w.-]+:)?meta\b/i, "no <meta"],
  [
    /xmlns(:[\w.-]+)?\s*=\s*(?!["']http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink)["'])/i,
    "no xmlns but the SVG and xlink namespaces",
  ],
  [/&#/, "no &# character reference"],
  [/\\/, "no backslash escape"],
]

/** The name of the first {@link FORBIDDEN} rule `svg` breaks, if any. */
function unsafeSvgRule(svg: string): string | undefined {
  return FORBIDDEN.find(([pattern]) => pattern.test(svg))?.[1]
}

Deno.test("unsafeSvgRule names the broken rule and passes self-contained SVGs", () => {
  const bad: [string, string][] = [
    ["<svg><script>alert(1)</script></svg>", "no <script"],
    ["<svg><h:script>alert(1)</h:script></svg>", "no <script"],
    ['<svg><rect onclick="alert(1)"/></svg>', "no on… event attribute"],
    ['<svg><rect/onload ="alert(1)"/></svg>', "no on… event attribute"],
    ["<svg><foreignObject/></svg>", "no <foreignObject"],
    ['<svg><image width="1"/></svg>', "no <image"],
    ['<svg><a href="javascript:alert(1)"/></svg>', "no javascript:"],
    [
      '<svg><use href="https://example.com/x.svg"/></svg>',
      "no href that does not start with #",
    ],
    [
      '<svg><use xlink:href="x.svg#a"/></svg>',
      "no href that does not start with #",
    ],
    [
      '<svg><rect fill="url(https://example.com/g)"/></svg>',
      "no url( that does not point to #…",
    ],
    [
      '<svg><use><set attributeName="xlink:href" to="x.svg#a"/></use></svg>',
      "no animated href",
    ],
    ["<svg><style>@import 'x.css';</style></svg>", "no @import"],
    ["<svg><meta/></svg>", "no <meta"],
    [
      '<svg xmlns:h="http://www.w3.org/1999/xhtml"/>',
      "no xmlns but the SVG and xlink namespaces",
    ],
    ["<svg><desc>&#60;</desc></svg>", "no &# character reference"],
    ["<svg><style>a{b:\\75 rl}</style></svg>", "no backslash escape"],
  ]
  for (const [svg, rule] of bad) assertEquals(unsafeSvgRule(svg), rule, svg)
  const good = [
    '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>',
    '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>',
    '<svg><use href="#a"/><rect fill="url(#g)"/></svg>',
    '<svg><text font-family="Geist" opacity="0.5">Requests per second</text></svg>',
  ]
  for (const svg of good) assertEquals(unsafeSvgRule(svg), undefined, svg)
})

Deno.test("no served blog SVG holds script or an outside reference", async () => {
  const files = await svgs("static/img/blog")
  assert(files.length >= 6, `found only ${files.length} SVGs`)
  const breaches: { file: string; rule: string }[] = []
  for (const file of files) {
    const rule = unsafeSvgRule(await Deno.readTextFile(new URL(file, root)))
    if (rule) breaches.push({ file, rule })
  }
  assertEquals(breaches, [])
})
