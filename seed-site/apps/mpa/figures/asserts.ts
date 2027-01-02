/** The old site's `@std/assert` calls on `@std/expect`, so its figure tests moved as written. */
import { expect } from "@std/expect"

export function assert(value: unknown, _message?: string): asserts value {
  expect(Boolean(value)).toBe(true)
}

export function assertEquals(actual: unknown, expected: unknown, _message?: string): void {
  expect(actual).toEqual(expected)
}

export function assertStringIncludes(actual: string, part: string, _message?: string): void {
  expect(actual).toContain(part)
}

export function assertAlmostEquals(actual: number, expected: number, tolerance = 1e-7): void {
  expect(Math.abs(actual - expected) <= tolerance).toBe(true)
}

export function assertThrows(
  fn: () => unknown,
  _kind?: new (...args: never[]) => Error,
  message?: string,
): void {
  expect(fn).toThrow(message)
}
