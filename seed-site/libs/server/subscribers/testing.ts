/**
 * Links of the site this one replaced, for tests. Its own code made them (`lib/mailing-list.ts`, and
 * `lib/unsubscribe.ts` from before #405 for version 1) for `ada@example.com`, with the made-up
 * secrets below. They are pinned rather than signed here, so a test checks what is in inboxes.
 */
export const OLD_SITE = {
  email: `ada@example.com`,
  secret: `old-site-test-secret-0123456789abcdef`,
  /** The old site's secret before its rotation. */
  previousSecret: `older-site-test-secret-0123456789abcdef`,
  /** Unsubscribe tokens that work, by the secret that signed them and their version. */
  unsubscribe: {
    version2:
      `eyJwdXJwb3NlIjoidW5zdWJzY3JpYmUiLCJ2ZXJzaW9uIjoyLCJwYXlsb2FkIjp7ImsiOiI1ODU0NzY5ODBiM2U3MWM0MzYzZGY4NDgwMGQ3MDRhOSJ9fQ.MXEq71eJIKSDAthvdwFYbNmTk_oFWkhoFyZ5KJH-3nI`,
    version1:
      `eyJwdXJwb3NlIjoidW5zdWJzY3JpYmUiLCJ2ZXJzaW9uIjoxLCJwYXlsb2FkIjp7fX0.ofpkjvOsQRrgy83sWC76azf4l4ycrV9_AGtoFb5ttDY`,
    previousVersion2:
      `eyJwdXJwb3NlIjoidW5zdWJzY3JpYmUiLCJ2ZXJzaW9uIjoyLCJwYXlsb2FkIjp7ImsiOiJiY2I0MTJjYjU1YjQ0N2Y4OTNiMTY3ZDA2ZjgzZmZkMiJ9fQ.05LcBWq2i3TlUej7KL0gnWxjrQCwApIyNmepNZs1I6k`,
    previousVersion1:
      `eyJwdXJwb3NlIjoidW5zdWJzY3JpYmUiLCJ2ZXJzaW9uIjoxLCJwYXlsb2FkIjp7fX0.F36SHDKQb8JOub1JZnaTjXwd-gsD5y3FNjqRWRr328U`,
  },
}
