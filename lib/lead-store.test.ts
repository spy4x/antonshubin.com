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

/** Keep the first save inside the lock until the competing call has started. */
async function holdRename(
  dir: string,
  maxBytes: number,
  compete: () => Promise<void>,
) {
  const { rename } = runtimeFileSystem
  const entered = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  runtimeFileSystem.rename = async (from, to) => {
    entered.resolve()
    await resume.promise
    await rename!(from, to)
  }
  const first = createLeadStore({ dir, maxBytes }).save(lead(1), AT)
  try {
    await Promise.race([entered.promise, first])
    await compete()
  } finally {
    runtimeFileSystem.rename = rename
    resume.resolve()
    await first
  }
}

Deno.test("simultaneous saves share the last brief's space across stores (#1158)", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir, maxBytes: briefBytes })
    let second!: Promise<Error>
    let started = false
    await holdRename(dir, briefBytes, async () => {
      const { mkdirp } = runtimeFileSystem
      try {
        runtimeFileSystem.mkdirp = (...args) => {
          started = true
          return mkdirp(...args)
        }
        second = assertRejects(() => store.save(lead(2), AT), Error, "cap")
        await new Promise((resolve) => setTimeout(resolve, 0))
      } finally {
        runtimeFileSystem.mkdirp = mkdirp
      }
    })
    await second
    assert(!started, "second save entered before the first rename finished")
    assertEquals((await store.list()).length, 1)
  })
})

Deno.test("an expired waiter cannot write after a stalled rename finishes (#1162)", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir })
    let expired = 0
    await holdRename(dir, briefBytes, async () => {
      const waiting = Promise.all(
        Array.from(
          { length: 32 },
          () =>
            store.save(lead(2), AT).catch((error) => {
              if (error.message.includes("busy")) {
                expired++
              }
            }),
        ),
      )
      const timer = AbortSignal.timeout(3000)
      await Promise.race([
        waiting,
        new Promise((resolve) => timer.onabort = resolve),
      ])
      assertEquals(expired, 32, "the waiting saves did not fall back")
      // Expired entries still occupy the queue until the writer returns.
      await Promise.race([
        assertRejects(() => store.save(lead(2), AT), Error, "busy"),
        new Promise((_, reject) =>
          AbortSignal.timeout(0).onabort = () =>
            reject(new Error("full queue accepted another waiter"))
        ),
      ])
    })
    await store.save(lead(3), AT)
    assertEquals((await store.list()).length, 2, "expired brief written")
  })
})

Deno.test("cold and warm saves use listed sizes without another stat (#1162)", async () => {
  await withDir(async (dir) => {
    await createLeadStore({ dir }).save(lead(1), AT)
    const store = createLeadStore({ dir })
    const { stat } = runtimeFileSystem
    try {
      runtimeFileSystem.stat = () => {
        throw new Error("redundant stat")
      }
      await store.save(lead(2), AT)
      await store.save(lead(3), AT)
    } finally {
      runtimeFileSystem.stat = stat
    }
  })
})

Deno.test("a stored brief that grows in place counts at its new size", async () => {
  await withDir(async (dir) => {
    const store = createLeadStore({ dir, maxBytes: 2 * briefBytes })
    const id = await store.save(lead(1), AT)
    await Deno.writeTextFile(`${dir}/${id}.json`, " ", { append: true })
    await assertRejects(() => store.save(lead(2), AT), Error, "cap")
  })
})

for (const vanished of [false, true]) {
  const action = vanished ? "ignores a vanished file" : "counts the file"
  Deno.test(`when the listing omits size, the cap ${action}`, async () => {
    await withDir(async (dir) => {
      const store = createLeadStore({ dir, maxBytes: briefBytes })
      const id = await store.save(lead(1), AT)
      const { readDir } = runtimeFileSystem
      try {
        runtimeFileSystem.readDir = async (path) => {
          const entries = await readDir(path)
          delete entries[0].size
          if (vanished) await store.remove(id)
          return entries
        }
        if (vanished) await store.save(lead(2), AT)
        else await assertRejects(() => store.save(lead(2), AT), Error, "cap")
      } finally {
        runtimeFileSystem.readDir = readDir
      }
    })
  })
}

for (const file of ["other.json", "partial.tmp"]) {
  Deno.test(`a new or growing ${file} counts against the cap`, async () => {
    await withDir(async (dir) => {
      const store = createLeadStore({ dir, maxBytes: 3 * briefBytes + 1 })
      await store.save(lead(1), AT)
      await Deno.writeTextFile(`${dir}/${file}`, "x")
      await store.save(lead(2), AT)
      await Deno.writeTextFile(`${dir}/${file}`, "xx")
      await assertRejects(() => store.save(lead(3), AT), Error, "cap")
    })
  })
}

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
    const second = await store.save(lead(2), AT)
    await assertRejects(() => store.save(lead(3), AT), Error, "cap")
    assertEquals((await store.list()).length, 2)
    await Deno.remove(`${dir}/${id}.json`)
    await store.save(lead(3), AT)
    assertEquals((await store.list()).length, 2)
    // If a name returns after it disappeared, measure it again.
    await Deno.writeTextFile(`${dir}/${id}.json`, "")
    await store.remove(second)
    await store.save(lead(4), AT)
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
