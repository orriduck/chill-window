/** Runs work that waits for animation frames (tree.js) in a hidden page too, where the browser sends none. */
export async function framesWhileHidden<T>(work: () => Promise<T>): Promise<T> {
  const frame = window.requestAnimationFrame
  window.requestAnimationFrame = (callback) => {
    let ran = false
    const run = (time: number) => {
      if (ran) return
      ran = true
      callback(time)
    }
    window.setTimeout(() => { if (document.hidden) run(performance.now()) }, 100)
    return frame.call(window, run)
  }
  try {
    return await work()
  } finally {
    window.requestAnimationFrame = frame
  }
}
