/**
 * The phone's Back button: while something is open over the map (a page of the panel, the assistant, the 3D view), Back closes it
 * instead of leaving the site. One extra history entry is held while anything is open, never more; it is given up when the thing is
 * closed on screen, so Back then does what it always did.
 *
 * The entry keeps the router's own state (so the app sees no change of page) and the same address.
 */
export interface HistoryLike {
  state: unknown
  pushState(state: unknown, unused: string): void
  back(): void
}
export interface PopTarget {
  addEventListener(type: 'popstate', listener: () => void): void
  removeEventListener(type: 'popstate', listener: () => void): void
}

export class BackGuard {
  private armed = false
  /** we asked the browser to go back ourselves: the next popstate is not the person's */
  private leaving = false
  private wanted = false
  private readonly onPop = () => {
    if (this.leaving) {
      this.leaving = false
      if (this.wanted) this.arm() // something was opened while our own step back was on its way
      return
    }
    if (!this.armed) return
    this.armed = false
    this.wanted = false
    this.close()
  }

  /** `close` puts away the top thing; call `set` again once the screen has settled. */
  constructor(private close: () => void, private history: HistoryLike = window.history, private target: PopTarget = window) {
    target.addEventListener('popstate', this.onPop)
  }

  /** Say whether anything is open now. */
  set(open: boolean): void {
    this.wanted = open
    if (this.leaving) return
    if (open && !this.armed) this.arm()
    else if (!open && this.armed) {
      this.armed = false
      this.leaving = true
      this.history.back()
    }
  }

  destroy(): void {
    this.target.removeEventListener('popstate', this.onPop)
  }

  private arm(): void {
    this.armed = true
    const state = this.history.state
    this.history.pushState({ ...(typeof state === 'object' && state ? state : {}), vgOpen: true }, '')
  }
}
