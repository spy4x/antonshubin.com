/// <reference lib="deno.ns" />
import { expect } from "@std/expect"

const ROOT = new URL(`../..`, import.meta.url).pathname
const SLUG = `admin-panel-for-every-feature`

/**
 * Runs `deno task blog:social`, so the task's own permissions are tested too, with `MPA_DOMAIN`
 * set to `site` (empty counts as unset) whatever the caller's environment holds.
 */
async function blogSocial(site: string, slug = SLUG) {
  const { code, stdout, stderr } = await new Deno.Command(`deno`, {
    args: [`task`, `--quiet`, `blog:social`, slug],
    cwd: ROOT,
    env: { MPA_DOMAIN: site },
    stdout: `piped`,
    stderr: `piped`,
  }).output()
  const decoder = new TextDecoder()
  return { code, stdout: decoder.decode(stdout), stderr: decoder.decode(stderr) }
}

Deno.test("refuses to print without MPA_DOMAIN and says how to set it", async () => {
  const { code, stdout, stderr } = await blogSocial(``)
  expect(code).not.toBe(0)
  expect(stdout).toBe(``)
  expect(stderr).toContain(`Set MPA_DOMAIN`)
})

Deno.test("refuses an MPA_DOMAIN with a scheme with a message, not a stack trace", async () => {
  const { code, stdout, stderr } = await blogSocial(`https://x.com`)
  expect(code).not.toBe(0)
  expect(stdout).toBe(``)
  expect(stderr).toContain(`MPA_DOMAIN must be a host`)
  expect(stderr).not.toContain(`    at `)
})

Deno.test("names an unknown slug and exits 1", async () => {
  const { code, stdout, stderr } = await blogSocial(`www.example.com`, `no-such-post`)
  expect({ code, stdout }).toEqual({ code: 1, stdout: `` })
  expect(stderr).toContain(`No post file has the slug no-such-post.`)
})
