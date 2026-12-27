// Which settings file the deploy agrees to upload (#1132). Real crypto with a
// throwaway key in a temp folder; every fake value contains "secret", so one
// check finds any of them in an error.
import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { encryptEnvFiles, generateAgeKey } from "@spy4x/server/env-age64"
import { checkDeployEnv } from "./deploy-env-check.ts"

const COMMITTED = `# Mail
MAIL_USER=secret-user-1
MAIL_PASS=new-secret-1
`

/** Runs `test` in a temp folder, removed afterwards. */
async function withRoot(test: (root: string) => Promise<void>): Promise<void> {
  const root = await Deno.makeTempDir()
  try {
    await test(root)
  } finally {
    await Deno.remove(root, { recursive: true })
  }
}

/** Writes a new key and `committed`, encrypted with it, as `.env.prod.age`. */
async function commit(root: string, committed: string): Promise<void> {
  await generateAgeKey(root)
  await Deno.writeTextFile(`${root}/.env.prod`, committed)
  await encryptEnvFiles(root)
}

/** The message that refuses `root`, once the whole error holds no value. */
async function refusal(root: string): Promise<string> {
  const error = await assertRejects(
    () => checkDeployEnv(root, ".env.prod"),
    Error,
  )
  assert(
    !Deno.inspect(error).includes("secret"),
    "the error, its cause included, must not show a value from an env file",
  )
  return error.message
}

/** Checks `local` against `committed`; returns the refusal's message. */
async function refusalOf(committed: string, local: string): Promise<string> {
  let message = ""
  await withRoot(async (root) => {
    await commit(root, committed)
    await Deno.writeTextFile(`${root}/.env.prod`, local)
    message = await refusal(root)
  })
  return message
}

function differsIn(keys: string): string {
  return `Deploy refused: .env.prod differs from .env.prod.age in ${keys}. Run`
}

Deno.test("the same settings pass and neither file is touched", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    const encrypted = await Deno.readTextFile(`${root}/.env.prod.age`)
    await checkDeployEnv(root, ".env.prod")
    assertEquals(await Deno.readTextFile(`${root}/.env.prod`), COMMITTED)
    assertEquals(await Deno.readTextFile(`${root}/.env.prod.age`), encrypted)
  })
})

Deno.test("comments, blank lines and key order do not matter", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.writeTextFile(
      `${root}/.env.prod`,
      "\nMAIL_PASS=new-secret-1\n\n# Other\nMAIL_USER=secret-user-1",
    )
    await checkDeployEnv(root, ".env.prod")
  })
})

Deno.test("a missing env file is refused with the command that creates it", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.remove(`${root}/.env.prod`)
    const message = await refusal(root)
    assertStringIncludes(message, "Deploy refused: .env.prod is missing.")
    assertStringIncludes(message, "`deno task env:decrypt`")
  })
})

Deno.test("an empty env file is refused with every key, sorted", async () => {
  assertStringIncludes(
    await refusalOf(COMMITTED, ""),
    differsIn("MAIL_PASS, MAIL_USER"),
  )
})

Deno.test("a changed value is refused with only its key and both ways out", async () => {
  const message = await refusalOf(
    COMMITTED,
    COMMITTED.replace("new-secret-1", "old-secret-1"),
  )
  assertStringIncludes(message, differsIn("MAIL_PASS"))
  assertStringIncludes(message, "`deno task env:decrypt`")
  assertStringIncludes(message, "`deno task env:encrypt`")
})

Deno.test("a key missing from the env file is refused, even when empty", async () => {
  assertStringIncludes(
    await refusalOf(`${COMMITTED}NEW_KEY=\n`, COMMITTED),
    differsIn("NEW_KEY"),
  )
})

Deno.test("a key only in the env file is refused, even when empty", async () => {
  assertStringIncludes(
    await refusalOf(COMMITTED, `${COMMITTED}OLD_KEY=\n`),
    differsIn("OLD_KEY"),
  )
})

Deno.test("a key set twice passes when its last value is the same", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.writeTextFile(
      `${root}/.env.prod`,
      `MAIL_PASS=old-secret-1\n${COMMITTED}`,
    )
    await checkDeployEnv(root, ".env.prod")
  })
})

Deno.test("a key set twice is refused when its last value differs", async () => {
  assertStringIncludes(
    await refusalOf(COMMITTED, `${COMMITTED}MAIL_PASS=old-secret-1\n`),
    differsIn("MAIL_PASS"),
  )
})

// Compose expands $b in double quotes, not in single ones.
Deno.test("a value that differs only in its quotes is refused", async () => {
  assertStringIncludes(
    await refusalOf("MAIL_PASS='secret$b'\n", 'MAIL_PASS="secret$b"\n'),
    differsIn("MAIL_PASS"),
  )
})

Deno.test("a missing encrypted file is refused", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.remove(`${root}/.env.prod.age`)
    assertStringIncludes(
      await refusal(root),
      "Deploy refused: .env.prod.age is missing",
    )
  })
})

Deno.test("a plaintext value in the encrypted file is refused by key", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.writeTextFile(
      `${root}/.env.prod.age`,
      "API_KEY=plain-secret-1\n",
      { append: true },
    )
    assertStringIncludes(
      await refusal(root),
      "Deploy refused: .env.prod.age holds API_KEY unencrypted",
    )
  })
})

Deno.test("a value encrypted for another key is refused by key", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    const encrypted = await Deno.readTextFile(`${root}/.env.prod.age`)
    await withRoot(async (other) => {
      await commit(other, COMMITTED)
      await Deno.writeTextFile(`${other}/.env.prod.age`, encrypted)
      const message = await refusal(other)
      assertStringIncludes(message, "MAIL_USER in .env.prod.age does not")
      assert(!message.includes("age64:"), "the message shows a ciphertext")
    })
  })
})

Deno.test("a damaged encrypted value is refused by key", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await Deno.writeTextFile(
      `${root}/.env.prod.age`,
      "MAIL_PASS=age64:damaged-secret!\n",
    )
    const message = await refusal(root)
    assertStringIncludes(message, "MAIL_PASS in .env.prod.age does not")
    assert(!message.includes("age64:"), "the message shows a ciphertext")
  })
})

Deno.test("without the age key the deploy stops", async () => {
  await withRoot(async (root) => {
    await commit(root, COMMITTED)
    await withRoot(async (keyless) => {
      for (const file of [".env.prod", ".env.prod.age"]) {
        await Deno.copyFile(`${root}/${file}`, `${keyless}/${file}`)
      }
      assertStringIncludes(await refusal(keyless), "key.txt")
    })
  })
})

Deno.test("a line that does not parse stops the deploy by its number", async () => {
  assertStringIncludes(
    await refusalOf(COMMITTED, "MAIL_USER=secret-user-1\nstray secret\n"),
    ".env.prod: unsupported env syntax at line 2",
  )
})
