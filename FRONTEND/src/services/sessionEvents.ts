/**
 * A tiny publish/subscribe channel so the HTTP layer can tell the auth layer that the server
 * no longer accepts the session (it expired, was revoked, or the password was changed
 * elsewhere), without the services importing React code.
 */
type Listener = () => void

const listeners = new Set<Listener>()

export function onSessionExpired(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitSessionExpired(): void {
  for (const listener of [...listeners]) listener()
}
