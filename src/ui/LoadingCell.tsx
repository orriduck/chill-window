import type { CSSProperties } from 'react'

/** Loading inside the menu bar: the cell fills up, with the same rounded shape that marks a choice. */
export function LoadingCell({ label, name, progress }: { label: string; name: string; progress: number }) {
  const percent = Math.max(0, Math.min(100, Math.round(progress)))
  return (
    <div className="solari-block loading-cell" role="progressbar" aria-label={name}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ '--load': `${percent}%` } as CSSProperties}>
      <span>{label}</span><span className="loading-pct">{percent}%</span>
    </div>
  )
}
