/** The attributes {@link eventAttrs} returns, ready to spread onto an element. */
export type EventAttrs =
  & { "data-umami-event": string }
  & { [key: `data-umami-event-${string}`]: string }

/**
 * The `data-umami-event` attribute and one `data-umami-event-<key>` per set property, for Umami's
 * own click tracking. Unset properties are left out.
 */
export function eventAttrs(
  name: string,
  props: Readonly<Record<string, string | undefined>> = {},
): EventAttrs {
  const attrs: EventAttrs = { "data-umami-event": name }
  for (const [key, value] of Object.entries(props)) {
    if (value) attrs[`data-umami-event-${key}`] = value
  }
  return attrs
}
