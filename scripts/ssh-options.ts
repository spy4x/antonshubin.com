/**
 * The options every ssh and rsync call of the deploy and of `publish:blog`
 * carries (#1123), so an unattended run cannot hang on a dead connection.
 * Connecting gives up after 10 seconds and a silent session after about 75.
 * A long silent image build is safe: the SSH server itself answers the
 * keep-alive, not the remote command.
 */
export const SSH_OPTIONS = [
  "-o",
  "ConnectTimeout=10",
  "-o",
  "ServerAliveInterval=15",
  "-o",
  "ServerAliveCountMax=4",
]
