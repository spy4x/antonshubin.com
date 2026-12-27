// Lighthouse's npm packages come from scripts/lighthouse/deno.lock, frozen: the
// lock names chrome.ts's pins, every run uses it, and a run refuses a package
// that is not the locked one.
import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { runnerArgs } from "./live.ts"

const HERE = new URL(`./`, import.meta.url)
const read = (name: string) => Deno.readTextFile(new URL(name, HERE))

Deno.test(`the Lighthouse lock names exactly the versions chrome.ts pins`, async () => {
  const pins = [...(await read(`chrome.ts`)).matchAll(
    /= `(npm:(?:@[^/`]+\/)?[^@/`]+@[^/`]+)/g,
  )].map((m) => m[1])
  const lock = JSON.parse(await read(`deno.lock`))
  assertEquals(
    Object.keys(lock.specifiers).toSorted(),
    [...new Set(pins)].toSorted(),
    `regenerate scripts/lighthouse/deno.lock with the command in chrome.ts`,
  )
})

Deno.test(`run.sh runs Lighthouse from the frozen lock with only the listed permissions`, async () => {
  const script = (await read(`run.sh`)).replaceAll(`\\\n`, ` `)
  const shared = script.match(/^LIGHTHOUSE_FLAGS=\(([^)]*)\)/m)?.[1] ?? ``
  const commands = script.split(`\n`)
    .filter((line) => /\bdeno run\b.*\/(?:runner|turns)\.ts\b/.test(line))
    .map((line) => line.replace(`"\${LIGHTHOUSE_FLAGS[@]}"`, shared))
  assertEquals(commands.length, 2)
  for (const command of commands) {
    const words = command.split(/\s+/)
    for (
      const flag of [`--frozen`, `"--lock=$HERE/deno.lock"`, `--no-prompt`]
    ) {
      assert(words.includes(flag), `add ${flag} to: ${command}`)
    }
    for (const flag of [`-A`, `--allow-all`, `--no-lock`, `--allow-write`]) {
      assert(!words.includes(flag), `remove ${flag} from: ${command}`)
    }
  }
})

Deno.test(`the live runner writes only its report and scratch folders`, () => {
  const args = runnerArgs(`/repo`, `mobile`, `https://example.com`, `/scratch`)
  assertEquals(args.filter((arg) => /^(-A|--allow-(all|write).*)$/.test(arg)), [
    `--allow-write=/repo/.lighthouseci/live/mobile,/scratch`,
  ])
})

/** A .tgz of an npm package whose code only throws `SERVED PACKAGE RAN`. */
async function otherTarball(
  name: string,
  version: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const files = {
    "package.json": JSON.stringify({
      name,
      version,
      type: `module`,
      exports: { ".": `./index.js`, "./*": `./index.js` },
    }),
    "index.js": `throw new Error("SERVED PACKAGE RAN")\nexport default 0\n` +
      `export const launch = 0\n`,
  }
  const blocks: Uint8Array<ArrayBuffer>[] = []
  const encode = (text: string) => new TextEncoder().encode(text)
  for (const [file, text] of Object.entries(files)) {
    const data = encode(text)
    const header = new Uint8Array(512)
    const put = (at: number, value: string) => header.set(encode(value), at)
    put(0, `package/${file}`)
    put(100, `0000644\0`)
    put(108, `0000000\0`)
    put(116, `0000000\0`)
    put(124, `${data.length.toString(8).padStart(11, `0`)}\0`)
    put(136, `00000000000\0`)
    put(148, `        `)
    put(156, `0`)
    put(257, `ustar\x0000`)
    const sum = header.reduce((total, byte) => total + byte, 0)
    put(148, `${sum.toString(8).padStart(6, `0`)}\0 `)
    const body = new Uint8Array(Math.ceil(data.length / 512) * 512)
    body.set(data)
    blocks.push(header, body)
  }
  blocks.push(new Uint8Array(1024))
  const gzip = new Blob(blocks).stream()
    .pipeThrough(new CompressionStream(`gzip`))
  return new Uint8Array(await new Response(gzip).arrayBuffer())
}

Deno.test(`the runner refuses a package that differs from the lock`, async () => {
  const lock = JSON.parse(await read(`deno.lock`))
  // "name@version", or "name@version_peer@version" for a package with peers.
  const locked = new Map<string, string[]>()
  for (const key of Object.keys(lock.npm)) {
    const [, name, version] = key.match(/^(@?[^@]+)@([^_]+)/)!
    locked.set(name, [...locked.get(name) ?? [], version])
  }
  const server = Deno.serve(
    { hostname: `127.0.0.1`, port: 0, onListen: () => {} },
    async (request) => {
      const path = decodeURIComponent(new URL(request.url).pathname).slice(1)
      const [name, version] = path.split(`/-/`)
      const versions = locked.get(name)
      if (!versions) return new Response(`not found`, { status: 404 })
      if (version) {
        const wanted = version.replace(/\.tgz$/, ``)
          .slice(name.split(`/`).at(-1)!.length + 1)
        return new Response(await otherTarball(name, wanted))
      }
      const origin = new URL(request.url).origin
      const entries = await Promise.all(versions.map(async (v) => {
        const digest = await crypto.subtle.digest(
          `SHA-512`,
          await otherTarball(name, v),
        )
        const file = `${name.split(`/`).at(-1)}-${v}.tgz`
        return [v, {
          name,
          version: v,
          dist: {
            tarball: `${origin}/${name}/-/${file}`,
            integrity: `sha512-${new Uint8Array(digest).toBase64()}`,
          },
        }]
      }))
      return Response.json({
        name,
        "dist-tags": { latest: versions[0] },
        versions: Object.fromEntries(entries),
        time: Object.fromEntries(
          versions.map((v) => [v, `2020-01-01T00:00:00.000Z`]),
        ),
      })
    },
  )
  // Empty: a package already in the cache is not checked against the lock again.
  const temp = await Deno.makeTempDir()
  try {
    const root = new URL(`../../`, HERE).pathname.replace(/\/$/, ``)
    const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
      args: runnerArgs(root, `mobile`, `http://127.0.0.1:1`, temp),
      cwd: temp,
      env: {
        DENO_DIR: `${temp}/deno-dir`,
        NPM_CONFIG_REGISTRY: `http://127.0.0.1:${server.addr.port}/`,
        CHROME_PATH: `/no/chrome`,
        LIGHTHOUSE_PROFILE: `mobile`,
        NO_COLOR: `1`,
      },
      signal: AbortSignal.timeout(60_000),
    }).output()
    const output = new TextDecoder().decode(stdout) +
      new TextDecoder().decode(stderr)
    assert(code !== 0, output)
    assert(!output.includes(`SERVED PACKAGE RAN`), output)
    assertStringIncludes(output, `Tarball checksum did not match`)
  } finally {
    await server.shutdown()
    await Deno.remove(temp, { recursive: true })
  }
})
