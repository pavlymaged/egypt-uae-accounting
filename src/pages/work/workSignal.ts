/*
 * A tiny announcement: "an action on an item has just succeeded".
 * The screens that run actions (post, return, approve, confirm ...) say it once, and two listeners react:
 *   - the My Work badge reloads its counts, and
 *   - when the person came from the inbox, the app takes them back to it.
 * Nothing here knows about any screen; it only carries the success text.
 * `null` means "the numbers changed, but the person is not finished with the item" (for example a new revision that
 * still has to be edited): the counts reload, the person stays where they are.
 */
type Listener = (message: string | null) => void;

const listeners = new Set<Listener>();

export function notifyWorkDone(message: string | null): void {
  listeners.forEach((listener) => listener(message));
}

export function onWorkDone(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
