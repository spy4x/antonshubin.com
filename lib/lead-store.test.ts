import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { UUID_V7_PATTERN } from "@spy4x/platform/universal/uuid"
import {
  createLeadStore,
  leadsMaxBytes,
  type StoredLead,
} from "./lead-store.ts"
import type { Lead } from "./lead-mail.ts"

const lead = (n: number): Lead => ({
  name: `Jane ${n}`,
  email: `jane${n}@example.com`,
  techStack: `Deno\nline "${n}"`,
})

const AT = new Date("2026-09-30T10:00:00.000Z")

async function withDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const root = await Deno.makeTempDir()
  try {
    await fn(`${root}/data/leads`)
  } finally {
    await Deno.remove(root, { recursive: true })
  }
}

Deno.test("saves each brief as its own private file in a private directory, listed oldest first", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir })
    const first = await store.save(lead(1), AT)
    const second = await store.save(lead(2), AT)
    assert(UUID_V7_PATTERN.test(first), first)
    assertEquals(await store.list(), [first, second])
    assertEquals(
      JSON.parse(await Deno.readTextFile(`${dir}/${first}.json`)) as StoredLead,
      { receivedAt: AT.toISOString(), lead: lead(1) },
    )
    assertEquals((await Deno.stat(dir)).mode! & 0o777, 0o700)
    assertEquals(
      (await Deno.stat(`${dir}/${first}.json`)).mode! & 0o777,
      0o600,
    )
    await store.remove(first)
    assertEquals(await store.list(), [second])
  })
})

Deno.test("a missing directory is an empty list", async () => {
  await withDir(async (dir) => {
    assertEquals(await createLeadStore({ dir }).list(), [])
  })
})

const briefBytes = new TextEncoder().encode(
  JSON.stringify({ receivedAt: AT.toISOString(), lead: lead(1) }, null, 2),
).length

Deno.test("simultaneous saves share the last brief's space across stores (#1158)", async () => {
  await withDir(async (dir) => {
    const options = { dir, maxBytes: briefBytes }
    const store = createLeadStore(options)
    const results = await Promise.allSettled([
      store.save(lead(1), AT),
      createLeadStore(options).save(lead(2), AT),
    ])
    const rejected = results.filter((r) => r.status === "rejected")
    assertEquals(rejected.length, 1)
    assert(rejected[0].reason.message.includes("cap"))
    assertEquals((await store.list()).length, 1)
  })
})

Deno.test("simultaneous saves both succeed when both briefs fit", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir, maxBytes: briefBytes * 2 })
    const ids = await Promise.all([
      store.save(lead(1), AT),
      store.save(lead(2), AT),
    ])
    assertEquals(await store.list(), ids.sort())
  })
})

Deno.test("a failed rename leaves room for the next brief", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir, maxBytes: briefBytes })
    const { rename } = runtimeFileSystem
    try {
      runtimeFileSystem.rename = () =>
        Promise.reject(new Error("rename failed"))
      await assertRejects(() => store.save(lead(1), AT), Error, "rename failed")
    } finally {
      runtimeFileSystem.rename = rename
    }
    const id = await store.save(lead(2), AT)
    assertEquals(await store.list(), [id])
  })
})

Deno.test("a reopened store counts existing briefs and notices manual deletion", async () => {
  await withDir(async (dir) => {
    const one = createLeadStore({ dir })
    const id = await one.save(lead(1), AT)
    const size = (await Deno.stat(`${dir}/${id}.json`)).size
    // The cap fits exactly two files of this size.
    const store = createLeadStore({ dir, maxBytes: size * 2 })
    await store.save(lead(2), AT)
    await assertRejects(() => store.save(lead(3), AT), Error, "cap")
    assertEquals((await store.list()).length, 2)
    await Deno.remove(`${dir}/${id}.json`)
    await store.save(lead(3), AT)
    assertEquals((await store.list()).length, 2)
  })
})

Deno.test("the size cap defaults to 10 MB and LEADS_MAX_BYTES overrides it", () => {
  // "" stands for unset: `undefined` would make the default read the env.
  assertEquals(leadsMaxBytes(""), 10 * 1024 * 1024)
  assertEquals(leadsMaxBytes("2048"), 2048)
  assertEquals(leadsMaxBytes("nonsense"), 10 * 1024 * 1024)
})

Deno.test("removing leftover temp files keeps the briefs", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir })
    const id = await store.save(lead(1), AT)
    await Deno.writeTextFile(`${dir}/x.json.1.0.abc.tmp`, "half")
    await store.removeTemp()
    const names = []
    for await (const entry of Deno.readDir(dir)) names.push(entry.name)
    assertEquals(names, [`${id}.json`])
  })
})
