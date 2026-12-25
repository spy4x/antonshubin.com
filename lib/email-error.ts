/**
 * What is wrong with a typed email address, in the words the brief and the
 * newsletter form show under the field; `undefined` when it can be sent. The
 * server checks the address again.
 */
export function emailError(email: string): string | undefined {
  if (!email.trim()) return "Enter your email"
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter an email like name@example.com"
  }
}
