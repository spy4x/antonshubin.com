import { join } from "@std/path"

/** A file to write: fetched from `url`, or the given `bytes` (never fetched). */
export type PullFile =
  & { target: string }
  & (
    | { url: string; bytes?: undefined }
    | { bytes: Uint8Array; url?: undefined }
  )

export interface PullOptions {
  files: PullFile[]
  /** Folders (relative to `dir`) whose files not in `files` are deleted. */
  roots: string[]
  fetch?: typeof fetch
  /** What the targets and roots are relative to; the process cwd by default. */
  dir?: string
}

/**
 * Fetches every `url` first and throws `<url> answered <status>` on a non-2xx
 * answer before anything is written or deleted. Then writes every target, and
 * deletes each file under a root that is not a target, with the directories
 * that leaves empty. Nothing outside `roots` is touched; a missing root is fine.
 * The fetched bytes are written as they are, so a huge upstream file is held in
 * memory.
 */
export async function pullFixtures(
  { files, roots, fetch = globalThis.fetch, dir = `.` }: PullOptions,
): Promise<void> {
  const contents = await Promise.all(files.map(async (f) => {
    if (f.bytes) return f.bytes
    const res = await fetch(f.url)
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`${f.url} answered ${res.status}`)
    }
    return new Uint8Array(await res.arrayBuffer())
  }))
  const targets = new Set<string>()
  for (const [i, { target }] of files.entries()) {
    const path = join(dir, target)
    targets.add(path)
    await Deno.mkdir(join(path, `..`), { recursive: true })
    await Deno.writeFile(path, contents[i])
  }
  for (const root of roots) await prune(join(dir, root), targets)
}

/** Deletes the files of `folder` not in `keep`; returns how many entries stay. */
async function prune(folder: string, keep: Set<string>): Promise<number> {
  let left = 0
  try {
    for await (const entry of Deno.readDir(folder)) {
      const path = join(folder, entry.name)
      if (entry.isDirectory) {
        if (await prune(path, keep) > 0) left++
        else await Deno.remove(path)
      } else if (keep.has(path)) left++
      else await Deno.remove(path)
    }
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) throw error
  }
  return left
}
