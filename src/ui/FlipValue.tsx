import React, { useEffect, useRef, useState } from 'react'

const LABEL_TRANSITION_MS = 160

interface FlipValueProps {
  flipKey: string
  children: React.ReactNode
  className?: string
}

export const FlipValue: React.FC<FlipValueProps> = ({ flipKey, children, className = '' }) => {
  const prevKeyRef = useRef(flipKey)
  const prevNodeRef = useRef<React.ReactNode>(children)
  const [flipState, setFlipState] = useState<{ token: number; leaving: React.ReactNode } | null>(null)

  useEffect(() => {
    if (prevKeyRef.current !== flipKey) {
      const leaving = prevNodeRef.current
      prevKeyRef.current = flipKey
      setFlipState((prev) => ({ token: (prev?.token ?? 0) + 1, leaving }))
    }
    prevNodeRef.current = children
  }, [flipKey, children])

  useEffect(() => {
    if (!flipState) return
    const timer = window.setTimeout(() => setFlipState(null), LABEL_TRANSITION_MS)
    return () => window.clearTimeout(timer)
  }, [flipState])

  return (
    <span className={`solari-text-stage ${className}`} data-flipping={flipState !== null}>
      {flipState && (
        <span key={`out-${flipState.token}`} className="solari-text-face is-leaving" aria-hidden="true">
          {flipState.leaving}
        </span>
      )}
      <span key={`in-${flipState?.token ?? 0}`} className={`solari-text-face ${flipState ? 'is-entering' : ''}`}>
        {children}
      </span>
    </span>
  )
}
