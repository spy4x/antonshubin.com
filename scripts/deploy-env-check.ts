/**
 * Lets `scripts/deploy.ts` upload only the committed settings: the env file is
 * git-ignored, so a stale copy would put an old password live (#1132).
 */

import {
  decryptValue,
  isAge64Value,
  parseEnvFile,
  readAgeKey,
} from "@spy4x/server/env-age64"

/** The raw text after `=` per key; as in Compose, a key's last line wins. */
function rawValues(content: string, path: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const { assignment } of parseEnvFile(content, path)) {
    if (assignment) values.set(assignment.key, assignment.value)
  }
  return values
}

/** Reads a file of `root`; a missing one refuses the deploy with `fix`. */
async function readOrRefuse(
  root: string,
  file: string,
  fix: string,
): Promise<string> {
  try {
    return await Deno.readTextFile(`${root}/${file}`)
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) throw error
    throw new Error(`Deploy refused: ${file} is missing. ${fix}`)
  }
}

/**
 * Throws unless `envFile` in `root` holds the same settings as its committed,
 * encrypted copy, which is decrypted in memory. Writes nothing. A message names
 * keys, never a value, and a decryption error is not passed on as `cause`.
 */
export async function checkDeployEnv(
  root: string,
  envFile: string,
): Promise<void> {
  const ageFile = `${envFile}.age`
  const encrypted = rawValues(
    await readOrRefuse(root, ageFile, "Restore it from git."),
    ageFile,
  )
  const { identity } = await readAgeKey(root)
  const committed = new Map<string, string>()
  for (const [key, value] of encrypted) {
    if (!isAge64Value(value)) {
      throw new Error(
        `Deploy refused: ${ageFile} holds ${key} unencrypted. Change that value, run \`deno task env:encrypt\` and merge it.`,
      )
    }
    try {
      committed.set(key, await decryptValue(value, identity))
    } catch {
      throw new Error(
        `Deploy refused: ${key} in ${ageFile} does not decrypt: the age key is the wrong one or the value is damaged.`,
      )
    }
  }

  const local = rawValues(
    await readOrRefuse(root, envFile, "Run `deno task env:decrypt`."),
    envFile,
  )
  const differing = [...new Set([...committed.keys(), ...local.keys()])]
    .filter((key) => committed.get(key) !== local.get(key))
    .sort()
  if (differing.length > 0) {
    throw new Error(
      `Deploy refused: ${envFile} differs from ${ageFile} in ${
        differing.join(", ")
      }. Run \`deno task env:decrypt\` to take the committed settings (it overwrites ${envFile}), or, if your copy holds a newer edit, \`deno task env:encrypt\` and merge it first.`,
    )
  }
}
