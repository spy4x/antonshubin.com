import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import {
  type EmbedState,
  embedUrl,
  isEmbedBookedMessage,
  isEmbedHeightMessage,
  MAX_EMBED_HEIGHT_PX,
  watchEmbedTimeout,
} from "./meet-embed.ts"

const ORIGIN = `https://meet.example.com`
/** Stands in for the embed's own iframe window and for any other window on the page. */
const frame = { name: `embed` } as unknown as Window
const sibling = { name: `sibling` } as unknown as Window

const height = (data: unknown, over: { origin?: string; source?: Window } = {}) =>
  isEmbedHeightMessage(
    { origin: over.origin ?? ORIGIN, source: over.source ?? frame, data },
    ORIGIN,
    frame,
  )

describe(`embedUrl`, () => {
  it(`appends the embed path and the theme asked for, and strips a trailing slash`, () => {
    expect(embedUrl(`${ORIGIN}/intro`, `light`)).toBe(`${ORIGIN}/intro/embed?theme=light`)
    expect(embedUrl(`${ORIGIN}/intro`, `dark`)).toBe(`${ORIGIN}/intro/embed?theme=dark`)
    expect(embedUrl(`${ORIGIN}/intro///`, `light`)).toBe(`${ORIGIN}/intro/embed?theme=light`)
  })
})

describe(`isEmbedHeightMessage`, () => {
  it(`takes a positive integer height from the embed's own frame and origin`, () => {
    expect(height({ type: `mig:height`, height: 838 })).toBe(838)
  })

  it(`ignores a message from another origin, even from the real frame`, () => {
    expect(height({ type: `mig:height`, height: 838 }, { origin: `https://evil.example.com` }))
      .toBeNull()
  })

  it(`ignores a message from another window, even from the right origin`, () => {
    expect(height({ type: `mig:height`, height: 838 }, { source: sibling })).toBeNull()
    expect(
      isEmbedHeightMessage(
        { origin: ORIGIN, source: frame, data: { type: `mig:height`, height: 838 } },
        ORIGIN,
        undefined,
      ),
    ).toBeNull()
  })

  it(`ignores another message type and a missing or non-object payload`, () => {
    expect(height({ type: `mig:other`, height: 838 })).toBeNull()
    expect(height(null)).toBeNull()
    expect(height(`mig:height`)).toBeNull()
  })

  it(`ignores a height that is not a positive integer`, () => {
    for (const bad of [`838`, NaN, Infinity, 0, -5, 838.5, null, undefined]) {
      expect(height({ type: `mig:height`, height: bad }), String(bad)).toBeNull()
    }
  })

  it(`clamps a height over the cap to it, and leaves one at the cap alone`, () => {
    expect(height({ type: `mig:height`, height: MAX_EMBED_HEIGHT_PX + 1 })).toBe(
      MAX_EMBED_HEIGHT_PX,
    )
    expect(height({ type: `mig:height`, height: 10 ** 9 })).toBe(MAX_EMBED_HEIGHT_PX)
    expect(height({ type: `mig:height`, height: MAX_EMBED_HEIGHT_PX })).toBe(MAX_EMBED_HEIGHT_PX)
  })
})

describe(`isEmbedBookedMessage`, () => {
  it(`counts mig:booked only from the embed's own frame and origin`, () => {
    const booked = { type: `mig:booked` }

    expect(isEmbedBookedMessage({ origin: ORIGIN, source: frame, data: booked }, ORIGIN, frame))
      .toBe(true)
    expect(isEmbedBookedMessage({ origin: ORIGIN, source: sibling, data: booked }, ORIGIN, frame))
      .toBe(false)
    expect(
      isEmbedBookedMessage(
        { origin: `https://evil.example.com`, source: frame, data: booked },
        ORIGIN,
        frame,
      ),
    ).toBe(false)
    expect(
      isEmbedBookedMessage(
        { origin: ORIGIN, source: frame, data: { type: `mig:height` } },
        ORIGIN,
        frame,
      ),
    ).toBe(false)
  })
})

describe(`calendar failure timeout`, () => {
  /** Stand in for the page and the island's live state while the clock advances. */
  function mount(visibilityState: DocumentVisibilityState) {
    const page = Object.assign(new EventTarget(), { visibilityState })
    const state = { current: `loading` as EmbedState }
    let failures = 0
    const stop = watchEmbedTimeout(page, state, () => {
      state.current = `failed`
      failures++
    })
    return {
      state,
      failures: () => failures,
      stop,
      change(next: DocumentVisibilityState) {
        page.visibilityState = next
        page.dispatchEvent(new Event(`visibilitychange`))
      },
    }
  }

  it(`waits in a hidden tab and never fails a calendar that loaded after showing`, () => {
    using time = new FakeTime()
    const calendar = mount(`hidden`)
    time.tick(16000)
    expect(calendar.failures()).toBe(0)
    calendar.change(`visible`)
    calendar.state.current = `ready`
    time.tick(8000)
    calendar.change(`hidden`)
    calendar.change(`visible`)
    time.tick(8000)
    expect(calendar.failures()).toBe(0)
  })

  it(`fails once after eight visible seconds even if the tab is shown again`, () => {
    using time = new FakeTime()
    const calendar = mount(`visible`)
    time.tick(7999)
    expect(calendar.failures()).toBe(0)
    time.tick(1)
    expect(calendar.failures()).toBe(1)
    calendar.change(`hidden`)
    calendar.change(`visible`)
    time.tick(8000)
    expect(calendar.failures()).toBe(1)
  })

  it(`cancels on hide and starts a full wait on every visible event`, () => {
    using time = new FakeTime()
    const calendar = mount(`visible`)
    time.tick(5000)
    calendar.change(`hidden`)
    time.tick(8000)
    expect(calendar.failures()).toBe(0)
    calendar.change(`visible`)
    time.tick(5000)
    calendar.change(`visible`)
    time.tick(7999)
    expect(calendar.failures()).toBe(0)
    time.tick(1)
    expect(calendar.failures()).toBe(1)
  })

  it(`stops both the current wait and future waits on unmount`, () => {
    using time = new FakeTime()
    const calendar = mount(`visible`)
    calendar.stop()
    time.tick(8000)
    calendar.change(`visible`)
    time.tick(8000)
    expect(calendar.failures()).toBe(0)
  })
})
