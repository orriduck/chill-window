if (typeof (globalThis as Record<string, unknown>).DOMRect === 'undefined') {
  ;(globalThis as Record<string, unknown>).DOMRect = class DOMRect {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get left() { return this.x }
    get top() { return this.y }
    get right() { return this.x + this.width }
    get bottom() { return this.y + this.height }
  }
}

export function fakeCanvas(): HTMLCanvasElement {
  const doc = { addEventListener: () => {}, removeEventListener: () => {}, pointerLockElement: null }
  return {
    style: { cursor: '', touchAction: '' },
    clientWidth: 1440,
    clientHeight: 900,
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
    getRootNode: () => doc,
    setAttribute: () => {},
    removeAttribute: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    setPointerCapture: () => {},
    releasePointerCapture: () => {}
  } as unknown as HTMLCanvasElement
}
