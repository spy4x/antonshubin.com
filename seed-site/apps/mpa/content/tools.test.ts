import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import { INFRA_NODES, LIVE_LINKS } from "./infrastructure.ts"
import { ARCHIVE, SECTIONS, SPOTLIGHT, TOOLS } from "./tools.ts"

it(`places each tool exactly once from spotlight through archive`, () => {
  expect(SPOTLIGHT).toBe(`seed`)
  expect(SECTIONS.map(({ id, title }) => [id, title])).toEqual([
    [`products`, `Products`],
    [`self-hosted`, `Self-hosted tools`],
    [`libraries`, `Libraries`],
    [`clis`, `Small CLIs`],
    [`workflow`, `Workflow`],
  ])
  expect(
    SECTIONS.map((section) =>
      `slugs` in section ? section.slugs : section.rows.map((row) => row.slug)
    ),
  ).toEqual([
    [`pursekin`, `issuemill`],
    [`caldav-mcp`, `mig`, `rostok`, `oko`, `caldav-tasks-web`, `zond`],
    [`ts-libs`, `preact-components`],
    [`clis`],
    [`dotfiles`],
  ])
  expect(ARCHIVE).toEqual([`air-quality-sensor`, `toread-today`])
  const pages = SECTIONS.flatMap((section) => `slugs` in section ? section.slugs : [])
  expect([SPOTLIGHT, ...pages, ...ARCHIVE]).toEqual(Object.keys(TOOLS))
})

it(`keeps the CLI row repository-only and outside the page registry`, () => {
  expect(SECTIONS[3]).toHaveProperty(`rows`, [{
    slug: `clis`,
    name: `clis`,
    status: `in-use`,
    repoUrl: `https://github.com/spy4x/clis`,
    note: `AI agents can run the email, calendar, tasks and telegram commands in a shell.`,
  }])
  expect(TOOLS).not.toHaveProperty(`clis`)
})

it(`lists current names, jobs and statuses in page order`, () => {
  expect(Object.entries(TOOLS).map(([slug, { name, job, status }]) => [slug, name, job, status]))
    .toEqual([
      [`seed`, `Seed`, `SaaS starter`, `in-use`],
      [
        `pursekin`,
        `Pursekin`,
        `finance tracker for a person or a family, in any mix of currencies`,
        `beta`,
      ],
      [`issuemill`, `Issuemill`, `runs AI coding agents on your GitHub issues`, `in-use`],
      [
        `caldav-mcp`,
        `caldav-mcp`,
        `remote MCP server with OAuth for CalDAV`,
        `in-use`,
      ],
      [`mig`, `mig`, `tiny self-hosted meeting scheduler`, `in-use`],
      [`rostok`, `rostok`, `one-command scaffolder for a self-hosted homelab`, `in-use`],
      [
        `oko`,
        `oko`,
        `one page for every self-hosted service, with its status and 30-day uptime from gatus`,
        `in-use`,
      ],
      [`caldav-tasks-web`, `caldav-tasks-web`, `web UI for CalDAV VTODO tasks`, `in-use`],
      [`zond`, `zond`, `internal health probe bridge for services behind SSO proxies`, `in-use`],
      [
        `ts-libs`,
        `ts-libs`,
        `TypeScript libraries for servers and browsers`,
        `ready`,
      ],
      [
        `preact-components`,
        `preact-components`,
        `server-rendered Preact and Tailwind components`,
        `beta`,
      ],
      [
        `dotfiles`,
        `My AI agent workflow`,
        `How I check the code AI agents write and limit what they spend`,
        `in-use`,
      ],
      [
        `air-quality-sensor`,
        `Air Quality Sensor`,
        `DIY ESP32-based air quality monitoring system`,
        `archived`,
      ],
      [
        `toread-today`,
        `Toread.Today`,
        `a cloud tool to organise things to read or watch later`,
        `archived`,
      ],
    ])
})

it(`links only tools with CI to their public pipelines`, () => {
  expect(Object.values(TOOLS).map((tool) => `ciUrl` in tool ? tool.ciUrl : undefined)).toEqual([
    `https://ci.antonshubin.com/repos/15`,
    `https://ci.antonshubin.com/repos/1`,
    undefined,
    `https://ci.antonshubin.com/repos/6`,
    `https://ci.antonshubin.com/repos/12`,
    `https://ci.antonshubin.com/repos/2`,
    `https://ci.antonshubin.com/repos/7`,
    `https://ci.antonshubin.com/repos/14`,
    `https://ci.antonshubin.com/repos/5`,
    `https://ci.antonshubin.com/repos/10`,
    `https://ci.antonshubin.com/repos/9`,
    undefined,
    undefined,
    undefined,
  ])
})

it(`keeps the spotlight, proof and progress lines`, () => {
  expect(TOOLS.seed.headline).toBe(`The groundwork every SaaS needs, already built.`)
  expect(TOOLS.seed.lede).toBe(
    `Seed is my MIT-licensed SaaS starter with teams, billing per member and an offline web app. I use it in production for Pursekin, my finance tracker. Seed itself is still a release candidate.`,
  )
  expect(Object.entries(TOOLS).flatMap(([slug, tool]) => `proof` in tool ? [slug] : [])).toEqual([
    `pursekin`,
    `issuemill`,
    `mig`,
    `rostok`,
    `oko`,
    `caldav-tasks-web`,
    `ts-libs`,
    `preact-components`,
  ])
  expect(TOOLS.pursekin.proof).toBe(`Sign-up is open.`)
  expect(TOOLS.issuemill.proof).toContain(`my own projects`)
  expect(TOOLS[`caldav-tasks-web`].proof).toContain(`Tested against Radicale`)
})

it(`offers live destinations, install commands or a repository and leaves the workflow unlinked`, () => {
  expect(
    Object.values(TOOLS).map((tool) =>
      `live` in tool
        ? tool.live.href
        : `install` in tool
        ? tool.install
        : `repoUrl` in tool
        ? tool.repoUrl
        : undefined
    ),
  ).toEqual([
    `https://app.seedsaas.com`,
    `https://pursekin.com`,
    `https://issuemill.com`,
    `https://github.com/spy4x/caldav-mcp`,
    `/book`,
    `deno install -g -A -n rostok jsr:@rostok/cli@1.37.0`,
    `https://dash.antonshubin.com`,
    `docker pull antonshubin/caldav-tasks-web:v1.10.0`,
    `https://github.com/spy4x/zond`,
    `deno add jsr:@spy4x/server@1.174.0`,
    `https://ui.antonshubin.com`,
    undefined,
    undefined,
    `https://toread-today.web.app`,
  ])
})

it(`names each install line's registry and pinned version, and credits the design's author`, () => {
  expect(
    Object.entries(TOOLS).flatMap(([slug, tool]) =>
      `registry` in tool ? [[slug, tool.registry, tool.version]] : []
    ),
  ).toEqual([
    [`mig`, `Docker Hub`, `v2.2.2`],
    [`rostok`, `JSR`, `1.37.0`],
    [`caldav-tasks-web`, `Docker Hub`, `v1.10.0`],
    [`ts-libs`, `JSR`, `1.174.0`],
    [`preact-components`, `JSR`, `19.5.0`],
  ])
  expect(TOOLS[`preact-components`].credit.text).toContain(`by Eirene.`)
  expect(TOOLS[`preact-components`].credit.links.map(({ href }) => href)).toEqual([
    `https://github.com/Eirene`,
    `https://isorokina.com/`,
  ])
})

it(`keeps both demo formats, the responsive spotlight and the poster-only and still images`, () => {
  expect(TOOLS.seed.media.srcset).toContain(`/video/tools/seed/poster.webp 1280w`)
  for (const [slug, tool] of Object.entries(TOOLS)) {
    if (slug === `dotfiles` || slug === `air-quality-sensor`) {
      expect(tool).not.toHaveProperty(`media`)
      continue
    }
    if (!(`media` in tool)) throw new Error(`Missing media for ${slug}`)
    const { media } = tool
    if (slug === `toread-today`) {
      expect(media.src).toBe(`/img/tools/toread-today/1-720.webp`)
      expect(media).not.toHaveProperty(`sources`)
      continue
    }
    const path = `/video/tools/${slug}`
    expect(media.src).toBe(slug === `seed` ? `${path}/poster.webp` : `${path}/poster-640.webp`)
    if (slug === `pursekin`) {
      expect(media).not.toHaveProperty(`sources`)
      expect(TOOLS.pursekin.media.alt).toContain(`Accounts screen`)
    } else {
      expect(media).toHaveProperty(`sources`, [
        { src: `${path}/demo.webm`, type: `video/webm` },
        { src: `${path}/demo.mp4`, type: `video/mp4` },
      ])
    }
  }
})

it(`describes the archived sensor as a device with source and no media`, () => {
  const sensor = TOOLS[`air-quality-sensor`]
  expect(sensor.kind).toBe(`device`)
  expect(sensor.status).toBe(`archived`)
  expect(sensor.pageTitle).toContain(`ESP32`)
  expect(sensor.summary).toContain(`PM2.5`)
  expect(sensor.repo).toBe(`spy4x/air-quality-sensor`)
  expect(sensor.runtime).toBe(`An ESP32 microcontroller`)
  expect(sensor.programmingLanguage).toBe(`C++`)
  for (const key of [`media`, `clip`, `screenshots`, `live`, `deployable`]) {
    expect(sensor).not.toHaveProperty(key)
  }
})

it(`offers the Pursekin beta, demo, hosting guide and price with a responsive still`, () => {
  const app = TOOLS.pursekin
  expect(app.kind).toBe(`app`)
  expect(app.status).toBe(`beta`)
  expect(app.pageTitle).toContain(`many currencies`)
  expect(app.summary).toContain(`original amount`)
  expect(app.repo).toBe(`spy4x/pursekin`)
  expect(app.programmingLanguage).toBe(`TypeScript`)
  expect(app.deployable).toBe(true)
  expect(app.appCategory).toBe(`FinanceApplication`)
  expect(app.live.href).toBe(`https://pursekin.com`)
  expect(app.demo.href).toBe(`https://demo.pursekin.com`)
  expect(app.selfHost.href).toBe(`https://pursekin.com/docs/self-host`)
  expect(app.proofLinks).toEqual([{ label: `See the price`, href: `https://pursekin.com/pricing` }])
  expect(app.clip).not.toHaveProperty(`video`)
  expect(app.clip.poster).toEqual({
    ...app.media,
    src: `/video/tools/pursekin/poster.webp`,
    srcset: `/video/tools/pursekin/poster-640.webp 640w, /video/tools/pursekin/poster.webp 1280w`,
  })
})

it(`keeps Toread.Today online without a repository and ships all three responsive screenshots`, () => {
  const app = TOOLS[`toread-today`]
  expect(app.kind).toBe(`app`)
  expect(app.status).toBe(`archived`)
  expect(app.pageTitle).toContain(`read or watch later`)
  expect(app.summary).toContain(`tags`)
  expect(app.deployable).toBe(true)
  expect(app.appCategory).toBe(`ProductivityApplication`)
  expect(app.live.href).toBe(`https://toread-today.web.app`)
  expect(app).not.toHaveProperty(`repo`)
  expect(app).not.toHaveProperty(`repoUrl`)
  expect(app.screenshots).toHaveLength(3)
  for (const [index, shot] of app.screenshots.entries()) {
    const path = `/img/tools/toread-today/${index + 1}`
    expect(shot.src).toBe(`${path}.webp`)
    expect(shot.srcset).toBe(`${path}-720.webp 720w, ${path}.webp 1600w`)
    expect(shot.width).toBe(1600)
    expect(shot.height).toBe([1306, 1307, 1306][index])
    expect(shot.alt).toContain([`Links list`, `Tags list`, `bookmarklet`][index])
    for (const src of [shot.src, `${path}-720.webp`]) {
      expect(Deno.statSync(new URL(`../static${src}`, import.meta.url)).isFile).toBe(true)
    }
  }
})

it(`keeps the map's tool descriptions and both links to mig's pipelines`, () => {
  for (const slug of [`mig`, `rostok`, `zond`] as const) {
    expect(INFRA_NODES.find((node) => node.id === slug)?.job).toBe(TOOLS[slug].job)
  }
  expect(INFRA_NODES.find((node) => node.id === `oko`)?.job).toBe(`Homelab service dashboard`)
  for (const links of [INFRA_NODES, LIVE_LINKS]) {
    expect(links.find((link) => link.id === `ci`)?.href).toBe(TOOLS.mig.ciUrl)
  }
})
