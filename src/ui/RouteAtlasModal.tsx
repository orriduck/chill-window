import React from 'react'
import { useTrainStore } from '../store/trainStore'
import { BIOME_REGISTRY, STATION_SPACING_M } from '../world/BiomeRegistry'

const LOOP_TOTAL_M = BIOME_REGISTRY.length * STATION_SPACING_M

/**
 * Pure geometry helper computing normalized loop angle & 2D SVG coordinates
 * for the 5-biome endless global railway loop diagram.
 */
export function computeAtlasPoint(distanceM: number, radius = 108, cx = 160, cy = 136): {
  x: number
  y: number
  angleRad: number
} {
  const frac = (((distanceM % LOOP_TOTAL_M) + LOOP_TOTAL_M) % LOOP_TOTAL_M) / LOOP_TOTAL_M
  const angleRad = -Math.PI * 0.5 + frac * Math.PI * 2
  return {
    x: cx + Math.cos(angleRad) * radius,
    y: cy + Math.sin(angleRad) * radius,
    angleRad
  }
}

export const RouteAtlasModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const distanceM = useTrainStore((s) => s.distanceM)
  const currentBiomeId = useTrainStore((s) => s.currentBiomeId)
  const currentBiomeName = useTrainStore((s) => s.currentBiomeName)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const nextStationDistanceM = useTrainStore((s) => s.nextStationDistanceM)
  const actions = useTrainStore((s) => s.actions)

  const trainPt = computeAtlasPoint(distanceM)
  const distText =
    nextStationDistanceM >= 1000
      ? `${(nextStationDistanceM / 1000).toFixed(1)} km`
      : `${nextStationDistanceM} m`

  return (
    <div
      className="atlas-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Global Railway Route Atlas"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="nordic-sheet atlas-modal">
        <div className="drawer-header">
          <div>
            <div className="nordic-eyebrow">Endless Global Loop · 12.0 km Cycle</div>
            <h3 className="drawer-title">Route Atlas</h3>
          </div>
          <button className="nordic-close-btn" onClick={onClose} aria-label="Close Route Atlas">
            ×
          </button>
        </div>

        <div className="atlas-body">
          {/* Minimalist SVG Loop Diagram */}
          <div className="atlas-map-wrap">
            <svg
              viewBox="0 0 320 272"
              className="atlas-svg"
              aria-label="5-Biome Scenic Railway Loop"
            >
              {/* Outer subtle topographic compass ring */}
              <circle
                cx="160"
                cy="136"
                r="108"
                fill="none"
                stroke="rgba(246,243,236,0.22)"
                strokeWidth="1.5"
                strokeDasharray="3 5"
              />
              <circle
                cx="160"
                cy="136"
                r="76"
                fill="none"
                stroke="rgba(246,243,236,0.08)"
                strokeWidth="1"
              />

              {/* Station Nodes around the 5-biome loop */}
              {BIOME_REGISTRY.map((biome, idx) => {
                const stopS = (idx + 1) * STATION_SPACING_M
                const pt = computeAtlasPoint(stopS)
                const isActive = biome.id === currentBiomeId
                return (
                  <g
                    key={biome.id}
                    className="atlas-node"
                    onClick={() => {
                      actions.jumpToBiome?.(biome.id)
                      onClose()
                    }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 6.5 : 4.5}
                      fill={isActive ? '#d9a55c' : '#161b20'}
                      stroke={isActive ? '#f0c27a' : 'rgba(246,243,236,0.72)'}
                      strokeWidth="1.5"
                    />
                  </g>
                )
              })}

              {/* Live Glowing Amber Express Marker */}
              <circle
                cx={trainPt.x}
                cy={trainPt.y}
                r="10"
                fill="rgba(217,165,92,0.24)"
              />
              <circle
                cx={trainPt.x}
                cy={trainPt.y}
                r="4.5"
                fill="#f0c27a"
                stroke="#14191d"
                strokeWidth="1.5"
              />

              {/* Center Minimal Readout */}
              <text
                x="160"
                y="128"
                textAnchor="middle"
                fill="rgba(246,243,236,0.52)"
                fontSize="8.5"
                letterSpacing="2.2"
              >
                NEXT STOP
              </text>
              <text
                x="160"
                y="147"
                textAnchor="middle"
                fill="#f6f3ec"
                fontSize="13.5"
                fontFamily="Iowan Old Style, Georgia, serif"
              >
                {nextStationName}
              </text>
              <text
                x="160"
                y="165"
                textAnchor="middle"
                fill="#d9a55c"
                fontSize="10"
                letterSpacing="1.4"
              >
                {distText.toUpperCase()}
              </text>
            </svg>
          </div>

          {/* 5-Biome Station Directory with One-Click Smooth Jump */}
          <div className="atlas-station-list">
            <div className="nordic-eyebrow" style={{ marginBottom: 4 }}>
              Currently in {currentBiomeName}
            </div>
            {BIOME_REGISTRY.map((biome, idx) => {
              const isCurrent = biome.id === currentBiomeId
              return (
                <div key={biome.id} className={`atlas-row ${isCurrent ? 'active' : ''}`}>
                  <div className="atlas-row-info">
                    <span className="atlas-row-name">{biome.stationName}</span>
                    <span className="atlas-row-sub">{biome.name}</span>
                  </div>
                  <div className="atlas-row-actions">
                    <button
                      className="nordic-link"
                      onClick={() => {
                        actions.jumpToBiome?.(biome.id)
                        onClose()
                      }}
                    >
                      Cruise
                    </button>
                    <span className="editorial-dot">·</span>
                    <button
                      className="nordic-link"
                      onClick={() => {
                        actions.jumpToStation?.(idx + 1)
                        onClose()
                      }}
                    >
                      Platform
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
