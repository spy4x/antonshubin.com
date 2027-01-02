// The pages Seed ships and antonshubin.com does not have: none of their addresses answers.
import { expect, test } from "@playwright/test"

const DROPPED = [
  "/terms",
  "/de/terms",
  "/changelog",
  "/changelog.xml",
  "/docs",
  "/docs/api",
  "/docs/get-started",
  "/docs/get-started.md",
]

for (const path of DROPPED) {
  test(`answers 404 at ${path}`, async ({ request }) => {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(404)
  })
}
