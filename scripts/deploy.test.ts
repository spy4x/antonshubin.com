// Guards the three settings that keep the newsletter subscriber list
// (data/subscribers.json) alive across deploys. Losing any one of them lets a
// deploy empty or overwrite the list, and nothing else would notice until a
// newsletter reached nobody. See docs/deploy.md "Subscriber data".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { globToRegExp } from "@std/path"

function read(path: string): string {
  return Deno.readTextFileSync(new URL(`../${path}`, import.meta.url))
}

/** The lines of a file, trimmed, so a check matches a whole entry, not a substring. */
function lines(path: string): string[] {
  return read(path).split("\n").map((line) => line.trim())
}

Deno.test("the persistent daily timer runs the current main gate without overrides", () => {
  const timer = lines("scripts/anton-deploy.timer")
  assert(timer.includes("OnCalendar=daily"))
  assert(timer.includes("Persistent=true"))
  const service = lines("scripts/anton-deploy.service")
  assertEquals(service.filter((line) => line.startsWith("ExecStart=")), [
    "ExecStart=%h/.deno/bin/deno task deploy",
  ])
  assert(service.includes("ExecStartPre=/usr/bin/git fetch origin main"))
  assert(
    service.includes("ExecStartPre=/usr/bin/git merge --ff-only FETCH_HEAD"),
  )
})

Deno.test("compose mounts data/ from the host, so a recreated container keeps it", () => {
  assert(
    lines("compose.yml").includes("- ./data:/app/data:z"),
    "compose.yml must bind-mount ./data at /app/data with the SELinux :z label",
  )
})

Deno.test("deploy rsync excludes /data/, so --delete never touches the list", () => {
  const rsync = read("scripts/deploy.ts").split("\n").find((line) =>
    line.includes("rsync -avz --delete")
  )
  assert(rsync, "scripts/deploy.ts no longer has the rsync --delete step")
  assert(
    rsync.includes("--exclude='/data/'"),
    "the rsync --delete step must exclude '/data/'",
  )
  // Either of these would bring data/ back into the transfer: --delete-excluded
  // deletes excluded paths too, and an --include wins over a later --exclude.
  assert(
    !rsync.includes("--delete-excluded"),
    "rsync must not use --delete-excluded",
  )
  assert(
    !rsync.includes("--include"),
    "rsync must not --include anything back",
  )
})

Deno.test("the image never carries a local data/ directory", () => {
  assert(
    lines(".dockerignore").includes("/data/"),
    ".dockerignore must list /data/",
  )
})

// .env.deploy holds the Cloudflare token (#268). It stays on the deploying
// machine: git ignores it, and neither rsync step may carry it to the server.
Deno.test("the Cloudflare token file is never committed or uploaded", () => {
  assert(
    lines("scripts/deploy.ts").some((line) =>
      line.includes("rsync -avz --delete") && line.includes("--exclude='.env*'")
    ),
    "even an old payload's filter must keep plaintext env files local",
  )
  assert(
    lines(".gitignore").includes(".env.deploy"),
    ".gitignore must list .env.deploy",
  )
  assert(
    lines(".dockerignore").includes(".env.*"),
    ".dockerignore must list .env.*, which keeps .env.deploy out of the source rsync",
  )
})

// compose.yml reads .env.prod alone, and a fresh worktree has no .env (#1089).
// The exact line also keeps .env.deploy off the server.
Deno.test("the env rsync uploads only the target's env file", () => {
  assert(
    lines("scripts/deploy.ts").includes('envFile: ".env.prod",'),
    "TARGET.envFile must be .env.prod",
  )
  assertEquals(
    lines("scripts/deploy.ts").filter((line) =>
      line.includes("rsync -avz") && !line.includes("--delete")
    ),
    [
      "const r2 = await run(`rsync -avz ${RSH} ${TARGET.envFile} ${REMOTE}`)",
    ],
  )
})

Deno.test("every rsync of the deploy ends a dead ssh connection", () => {
  const rsyncs = lines("scripts/deploy.ts").filter((line) =>
    line.includes("rsync -avz")
  )
  assertEquals(rsyncs.length, 2, "expected the source and the env rsync")
  for (const line of rsyncs) {
    assert(
      line.includes("${RSH}"),
      `An rsync must end a dead connection, so add \${RSH} to: ${line}`,
    )
  }
  assert(
    lines("scripts/deploy.ts").includes(
      'const RSH = `-e "ssh ${SSH_OPTIONS.join(" ")}"`',
    ),
    'RSH must pass the shared options to rsync, so set it to -e "ssh <SSH_OPTIONS>"',
  )
})

Deno.test("the deploy checks its source after the lock, before the server", () => {
  const source = read("scripts/deploy.ts")
  const lock = source.indexOf("await acquireDeployLock(")
  const check = source.indexOf(
    "await checkDeploySource(git, false)",
  )
  assert(lock >= 0 && check > lock, "checkDeploySource must follow the lock")
  for (
    const later of [
      "\n  checkPosts()",
      "await run(",
      "await liveBuildId(TARGET.domain",
      "rsync -avz --delete",
    ]
  ) {
    assert(
      check < source.indexOf(later),
      `checkDeploySource must run before ${later.trim()}`,
    )
  }
})

// The env rsync uploads whatever .env.prod lies in the checkout (#1132).
Deno.test("the deploy checks its env file after the source, before the server", () => {
  const source = read("scripts/deploy.ts")
  const check = source.indexOf(
    '\n  await checkDeployEnv(".", TARGET.envFile)\n',
  )
  assert(
    check > source.indexOf("await checkDeploySource("),
    "checkDeployEnv must follow checkDeploySource",
  )
  for (
    const later of [
      "\n  checkPosts()",
      "await run(",
      "await liveBuildId(TARGET.domain",
      "rsync -avz --delete",
      "${TARGET.envFile} ${REMOTE}",
    ]
  ) {
    assert(
      check < source.indexOf(later),
      `checkDeployEnv must run before ${later.trim()}`,
    )
  }
})

/** True when a .dockerignore entry keeps a .gitignore entry out of the upload. */
function dockerignored(entry: string): boolean {
  return lines(".dockerignore").some((rule) =>
    rule === entry ||
    (rule.endsWith("/") && entry.startsWith(rule.replace(/^\//, ""))) ||
    (rule.includes("*") && globToRegExp(rule).test(entry))
  )
}

// The source rsync and the image both read .dockerignore, so a file git ignores
// but .dockerignore does not is uploaded (#1089).
Deno.test("every .gitignore entry is also in .dockerignore", () => {
  // Written by the deploy itself and uploaded on purpose (#495).
  const uploaded = "lib/sitemap-lastmod.json"
  const ignored = lines(".gitignore").filter((line) =>
    line && !line.startsWith("#")
  )
  assert(ignored.includes(uploaded), `.gitignore no longer lists ${uploaded}`)
  assert(
    !dockerignored(uploaded),
    `.dockerignore must not cover ${uploaded}: the image needs it`,
  )
  for (const entry of ignored.filter((line) => line !== uploaded)) {
    assert(
      dockerignored(entry),
      `what git ignores must stay off the server: add "${entry}" to .dockerignore`,
    )
  }
})

// Fresh needs one build id for the server HTML and the client bundle, or every
// hydrated image downloads twice (#593). The image has no git, so the id must
// reach the build step through DENO_DEPLOYMENT_ID.
Deno.test("the Dockerfile declares BUILD_ID before the build that reads it", () => {
  const dockerfile = lines("Dockerfile")
  const arg = dockerfile.findIndex((line) => line.startsWith("ARG BUILD_ID"))
  const build = dockerfile.findIndex((line) =>
    line.startsWith("RUN") && line.includes("deno task build")
  )
  assert(build >= 0, "the Dockerfile no longer runs deno task build")
  assert(arg >= 0 && arg < build, "ARG BUILD_ID must come before the build")
})

Deno.test("the Dockerfile build sets DENO_DEPLOYMENT_ID from BUILD_ID", () => {
  const build = lines("Dockerfile").find((line) =>
    line.startsWith("RUN") && line.includes("deno task build")
  )
  assert(build, "the Dockerfile no longer runs deno task build")
  assert(
    build.includes("DENO_DEPLOYMENT_ID=${BUILD_ID}"),
    "the build must run with DENO_DEPLOYMENT_ID=${BUILD_ID}",
  )
})

// The sitemap dates file is gitignored and carried only by the source rsync
// (#495); scripts/sitemap-dates-file.ts writes and removes it around it.
Deno.test("the deploy runs the source rsync inside withSitemapDates", () => {
  const source = read("scripts/deploy.ts")
  const start = source.indexOf("await withSitemapDates(")
  assert(start >= 0, "scripts/deploy.ts must call withSitemapDates")
  const call = source.slice(start, source.indexOf("\n  )\n", start))
  assert(
    call.includes("rsync -avz --delete"),
    "the source rsync must be the upload step of withSitemapDates",
  )
})

// The purge needs the build that was live before anything is uploaded (#268),
// and only deployWithRollback may start the upload, so a failure rolls back.
Deno.test("the deploy reads the live build first and uploads only inside the rollback", () => {
  const source = read("scripts/deploy.ts")
  const liveRead = source.indexOf("await liveBuildId(TARGET.domain")
  const release = source.indexOf("const release = async () => {")
  const end = source.indexOf("\n  }\n", release)
  const guarded = source.indexOf("await deployWithRollback(")
  assert(liveRead >= 0 && release > liveRead, "liveBuildId must run first")
  assert(guarded > end, "deploy.ts must call deployWithRollback")
  const body = source.slice(release, end)
  for (const step of ["rsync -avz --delete", "upCommand(PRODUCTION"]) {
    assert(body.includes(step), `${step} must be part of release`)
  }
  assert(
    source.slice(guarded).includes("\n    release,\n"),
    "release is not passed",
  )
})

// Docker's default log dies with the container every deploy replaces (#1121).
Deno.test("the web container logs to the journal, which outlives a deploy", () => {
  assert(
    read("compose.yml").includes("\n    logging:\n      driver: journald\n"),
    "compose.yml must set logging.driver: journald on web, or a deploy deletes its log",
  )
})

// Only the new version is worth reading, and a warning must not wait out the
// Lighthouse step.
Deno.test("the deploy checks the sitemap's pages after the rollback step, before Lighthouse", () => {
  const source = read("scripts/deploy.ts")
  const guarded = source.indexOf("await deployWithRollback(")
  const check = source.indexOf("await failingSitemapPages(TARGET.domain)")
  assert(guarded >= 0 && check > guarded, "check after deployWithRollback")
  assert(check < source.indexOf("systemdRunArgs("), "check before Lighthouse")
})

Deno.test("the deploy checks the posts before it contacts the server", () => {
  const source = read("scripts/deploy.ts")
  const check = source.indexOf("\n  checkPosts()")
  const firstRun = source.indexOf("await run(")
  const liveRead = source.indexOf("await liveBuildId(TARGET.domain")
  assert(check >= 0, "scripts/deploy.ts must call checkPosts()")
  assert(check < firstRun && check < liveRead, "checkPosts() must run first")
})

// The live container gets no more than the site needs (#1111, No. 4).
Deno.test("the image runs as the deno user, set after the build", () => {
  const file = lines("Dockerfile")
  const user = file.findLastIndex((line) => line.startsWith("USER "))
  assertEquals(file[user], "USER deno")
  assert(
    user > file.findIndex((line) => line.includes("deno task build")),
    "USER must follow the build, which writes as root",
  )
  assert(
    user < file.findIndex((line) => line.startsWith("CMD ")),
    "USER must precede CMD",
  )
})

// Uploaded files keep the deploying machine's owner-only modes.
Deno.test("the image's source is readable by a user who does not own it", () => {
  assertEquals(
    lines("Dockerfile").filter((line) => /^COPY .*\. \.$/.test(line)),
    ["COPY --chmod=755 . ."],
  )
})

Deno.test("the web container cannot gain privileges", () => {
  assert(
    read("compose.yml").includes(
      '\n    security_opt: ["no-new-privileges:true"]\n',
    ),
    "compose.yml must set no-new-privileges on web",
  )
})

Deno.test("the web container holds no Linux capability", () => {
  assert(
    read("compose.yml").includes('\n    cap_drop: ["ALL"]\n'),
    "compose.yml must drop ALL capabilities on web",
  )
})

Deno.test("the start task grants only what the server needs", () => {
  assertEquals(
    JSON.parse(read("deno.json")).tasks.start.split(" "),
    [
      "deno",
      "serve",
      "--no-prompt",
      "-N",
      "-E",
      "-R=.",
      "-W=data",
      "_fresh/server.js",
    ],
  )
})
