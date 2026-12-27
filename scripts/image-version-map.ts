/**
 * Each picture's content version, computed once per build by vite.config.ts
 * (docs/cache-control.md "Picture versions"): `{"/img/…": "<12 hex digits>"}`,
 * the first six bytes of the file's SHA-256. The same bytes give the same
 * version in every build.
 */
export async function imageVersionMap(
  dir: string,
  prefix: string,
): Promise<Record<string, string>> {
  const versions: Record<string, string> = {}
  for await (const entry of Deno.readDir(dir)) {
    const file = `${dir}/${entry.name}`
    const path = `${prefix}/${entry.name}`
    if (entry.isDirectory) {
      Object.assign(versions, await imageVersionMap(file, path))
      continue
    }
    const hash = await crypto.subtle.digest(
      "SHA-256",
      await Deno.readFile(file),
    )
    versions[path] = Array.from(
      new Uint8Array(hash, 0, 6),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("")
  }
  return versions
}
