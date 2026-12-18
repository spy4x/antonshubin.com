import { assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  latestBranchPipeline,
  type WoodpeckerPipeline,
} from "./github-snapshot.ts"

function run(
  number: number,
  event: string,
  branch: string,
  status = "success",
): WoodpeckerPipeline {
  return { number, status, event, branch, started: 100, finished: 200 }
}

Deno.test("latestBranchPipeline skips pull-request runs and other branches", () => {
  const got = latestBranchPipeline(
    [
      run(9, "pull_request", "main", "failure"),
      run(8, "push", "feat/x", "failure"),
      run(7, "push", "main"),
      run(6, "push", "main", "failure"),
    ],
    "main",
    10,
  )
  assertEquals(got, {
    status: "success",
    pipeline: 7,
    at: new Date(200_000).toISOString(),
    url: "https://ci.antonshubin.com/repos/10/pipeline/7",
  })
})

Deno.test("latestBranchPipeline keeps the last finished run over newer unfinished ones", () => {
  const got = latestBranchPipeline(
    [
      run(9, "push", "main", "pending"),
      run(8, "push", "main", "running"),
      run(7, "push", "main", "failure"),
      run(6, "push", "main"),
    ],
    "main",
    10,
  )
  assertEquals(got?.pipeline, 7)
  assertEquals(got?.status, "failure")
})

Deno.test("latestBranchPipeline falls back to the newest run when none finished", () => {
  const got = latestBranchPipeline(
    [run(9, "push", "main", "pending"), run(8, "push", "main", "running")],
    "main",
    10,
  )
  assertEquals(got?.pipeline, 9)
  assertEquals(got?.status, "pending")
})

Deno.test("latestBranchPipeline returns null when the branch has no push run", () => {
  assertEquals(
    latestBranchPipeline([run(1, "pull_request", "main")], "main", 9),
    null,
  )
})
