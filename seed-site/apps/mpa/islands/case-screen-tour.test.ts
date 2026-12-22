import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { trackCaseTry } from "./case-screen-tour.tsx"
import type { UmamiTracker } from "./site-search.tsx"

/** A tracker that records what it was told, as Umami's `window.umami` would send it. */
function recorder(): UmamiTracker & { sent: [string, Record<string, string | number>][] } {
  const sent: [string, Record<string, string | number>][] = []
  return { sent, track: (name, data) => sent.push([name, data]) }
}

describe(`trackCaseTry`, () => {
  it(`sends case-try with the item, the tour part and the step`, () => {
    const umami = recorder()

    trackCaseTry(`demo-a`, `demo-a-one`, umami)

    expect(umami.sent).toEqual([
      [`case-try`, { item: `demo-a`, part: `tour`, step: `demo-a-one` }],
    ])
  })

  it(`sends the part it is given, once per part, when a step id is shared`, () => {
    const umami = recorder()

    trackCaseTry(`demo-e`, `phone`, umami, `device`)
    trackCaseTry(`demo-e`, `phone`, umami, `device`)
    trackCaseTry(`demo-e`, `phone`, umami)

    expect(umami.sent).toEqual([
      [`case-try`, { item: `demo-e`, part: `device`, step: `phone` }],
      [`case-try`, { item: `demo-e`, part: `tour`, step: `phone` }],
    ])
  })

  it(`sends one event when the same step is picked twice, and one for another step`, () => {
    const umami = recorder()

    trackCaseTry(`demo-b`, `demo-b-one`, umami)
    trackCaseTry(`demo-b`, `demo-b-one`, umami)
    trackCaseTry(`demo-b`, `demo-b-two`, umami)

    expect(umami.sent.map(([, data]) => data.step)).toEqual([`demo-b-one`, `demo-b-two`])
  })

  it(`sends nothing without the tracker, and still counts the step once it appears`, () => {
    const umami = recorder()

    trackCaseTry(`demo-c`, `demo-c-one`, undefined)
    trackCaseTry(`demo-c`, `demo-c-one`, umami)

    expect(umami.sent.length).toBe(1)
  })

  it(`never throws when the tracker does`, () => {
    const throwing: UmamiTracker = {
      track: () => {
        throw new Error(`blocked`)
      },
    }

    expect(() => trackCaseTry(`demo-d`, `demo-d-one`, throwing)).not.toThrow()
  })
})
