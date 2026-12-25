/**
 * Stack-safe array helpers for JavaScriptCore (iOS Safari / WKWebView), which throws
 * `RangeError: Maximum call stack size exceeded` on variadic spread/apply calls
 * (`dst.push(...src)`, `Math.min(...arr)`, `Math.max(...arr)`) around ~40k–65k arguments.
 */

export function appendAll<T>(dst: T[], src: Iterable<T>): T[] {
  for (const item of src) dst.push(item)
  return dst
}

export function arrayMin(values: ArrayLike<number>, start = 0, end = values.length): number {
  let min = Infinity
  for (let i = start; i < end; i++) {
    const v = values[i]
    if (v < min) min = v
  }
  return min
}

export function arrayMax(values: ArrayLike<number>, start = 0, end = values.length): number {
  let max = -Infinity
  for (let i = start; i < end; i++) {
    const v = values[i]
    if (v > max) max = v
  }
  return max
}
