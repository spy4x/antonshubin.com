import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { setOptOut } from "./analytics-opt-out.tsx"

/** A storage that keeps what it is given in a map. */
function memory(): Storage & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as Storage & { items: Map<string, string> }
}

describe(`setOptOut`, () => {
  it(`stores umami.disabled as 1, the key Umami's tracker honours, when counting is switched off`, () => {
    const storage = memory()

    expect(setOptOut(true, storage)).toBe(true)

    expect([...storage.items]).toEqual([[`umami.disabled`, `1`]])
  })

  it(`removes umami.disabled when counting is switched back on`, () => {
    const storage = memory()
    setOptOut(true, storage)

    expect(setOptOut(false, storage)).toBe(true)

    expect(storage.items.size).toBe(0)
  })

  it(`reports false, so the page says nothing changed, when the browser refuses to store it`, () => {
    const refusing = {
      setItem: () => {
        throw new DOMException(`blocked`, `SecurityError`)
      },
      removeItem: () => {
        throw new DOMException(`blocked`, `SecurityError`)
      },
    }

    expect(setOptOut(true, refusing)).toBe(false)
    expect(setOptOut(false, refusing)).toBe(false)
  })
})
