import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { notFoundButtons } from "./error-page.tsx"

const labels = (path: string) => notFoundButtons(path).map(({ label }) => label)

describe(`notFoundButtons`, () => {
  const table: [string, string[]][] = [
    [`/`, [`Home`, `Work`, `Tools`, `Writing`]],
    [`/nope`, [`Home`, `Work`, `Tools`, `Writing`]],
    [`/blog/x`, [`Back to Writing`, `Work`, `Tools`]],
    [`/blog`, [`Back to Writing`, `Work`, `Tools`]],
    [`/blog/`, [`Back to Writing`, `Work`, `Tools`]],
    [`/work/x`, [`Back to Work`, `Tools`, `Writing`]],
    [`/tools/x`, [`Back to Tools`, `Work`, `Writing`]],
    [`/catalog/x`, [`Back to Services`, `Work`, `Tools`, `Writing`]],
    [`/about/x`, [`Back to About`, `Work`, `Tools`, `Writing`]],
    [`/how-i-work/x`, [`Back to How I work`, `Work`, `Tools`, `Writing`]],
    [`/infrastructure/x`, [`Back to Infrastructure`, `Work`, `Tools`, `Writing`]],
    [`/blogs/x`, [`Home`, `Work`, `Tools`, `Writing`]],
  ]
  for (const [path, expected] of table) {
    it(`gives ${path} the buttons ${expected.join(`, `)}`, () => {
      expect(labels(path)).toEqual(expected)
    })
  }

  it(`links each button to its section, or to the home page`, () => {
    expect(notFoundButtons(`/blog/x`).map(({ href }) => href)).toEqual([`/blog`, `/work`, `/tools`])
    expect(notFoundButtons(`/`).map(({ href }) => href)).toEqual([`/`, `/work`, `/tools`, `/blog`])
  })
})
