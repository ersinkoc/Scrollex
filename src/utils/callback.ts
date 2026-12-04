/**
 * Reports an error thrown (or a rejection returned) by a user callback that no caller of the library can observe:
 * a DOM event, a kernel event, a timer.
 */
export function reportCallbackError(label: string, error: unknown): void {
  console.error(`[Scrollex] Error in ${label}:`, error)
}

/**
 * Gives a promise returned by a user callback a rejection handler, so that an async callback that fails is
 * reported instead of becoming an unhandled rejection. Anything else is ignored.
 */
export function observeCallbackResult(result: unknown, label: string): void {
  if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
    Promise.resolve(result as PromiseLike<unknown>).then(undefined, (error: unknown) => {
      reportCallbackError(label, error)
    })
  }
}
