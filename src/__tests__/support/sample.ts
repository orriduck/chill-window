/** Every `every`-th place. The weekly audit sets `AUDIT_ALL=1` and takes them all. */
export const sample = <T>(places: readonly T[], every: number): T[] =>
  process.env.AUDIT_ALL ? [...places] : places.filter((_, i) => i % every === 0)
