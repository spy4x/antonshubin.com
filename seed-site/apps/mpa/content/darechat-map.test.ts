import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { dareEdges, dareFlows, dareTiers, flowNodes } from "./darechat-map.ts"
import { requireProject } from "./projects.ts"

const description = requireProject(`truth-or-dare`).description.toLowerCase()

describe(`the DareChat map's data`, () => {
  it(`says only phrases of the project description in every label, note, arrow verb and sentence`, () => {
    const phrases = [
      ...dareTiers.flatMap((t) => [t.note, ...t.nodes.flatMap((n) => [n.label, n.note])]),
      ...dareFlows.map((f) => f.sentence),
      ...dareEdges.map((e) => e.verb),
    ].filter((p): p is string => p !== undefined)

    expect(phrases.filter((p) => !description.includes(p.toLowerCase()))).toEqual([])
  })

  it(`lights at least one box in every flow, and gives every box its own id`, () => {
    for (const flow of dareFlows) expect(flowNodes(flow.id).length, flow.id).toBeGreaterThan(0)
    const ids = dareTiers.flatMap((t) => t.nodes.map((n) => n.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it(`starts every arrow at its row or a lit box in it and joins a lit box in its row to one in the next`, () => {
    for (const edge of dareEdges) {
      const row = dareTiers.findIndex((t) => t.id === edge.after)
      const tier = dareTiers[row]
      expect(
        edge.from === tier.title ||
          tier.nodes.some((n) => n.label === edge.from && n.flows.includes(edge.flow)),
        `${edge.id}: starts at ${edge.from}, not this row or a lit box in it`,
      ).toBe(true)
      const lit = (i: number) => dareTiers[i]?.nodes.some((n) => n.flows.includes(edge.flow))
      expect(lit(row), `${edge.id}: nothing lit above`).toBe(true)
      expect(lit(row + 1), `${edge.id}: nothing lit below`).toBe(true)
    }
  })

  it(`lights an arrow in every flow, so no flow is a lone box`, () => {
    for (const flow of dareFlows) {
      expect(dareEdges.some((e) => e.flow === flow.id), flow.id).toBe(true)
    }
  })

  it(`has a rule in the stylesheet for every flow's sentence, tick and boxes`, () => {
    const css = Deno.readTextFileSync(new URL(`../styles.css`, import.meta.url))

    for (const { id } of dareFlows) {
      const picked = `[data-dare-map]:has(#dare-flow-${id}:checked)`
      for (
        const rule of [
          `${picked} [data-dare-sentence=${id}]`,
          `${picked} [data-flows~=${id}] [data-dare-lit]`,
          `${picked} [data-flows~=${id}]`,
        ]
      ) expect(css, rule).toContain(rule)
    }
  })
})
