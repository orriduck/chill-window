import React from 'react'

export interface HudIconProps {
  size?: number
  className?: string
}

export const Svg: React.FC<{ size?: number; className?: string; children: React.ReactNode }> = ({
  size = 18,
  className,
  children
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
)

// --- Camera Mode Icons ---

export const IconWindowView: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="4" width="15" height="12" rx="2.5" />
    <path d="M3.5 13.5l3.8-4 2.9 2.6 2.6-2.8 3.7 4.2" />
    <circle cx="13.5" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
  </Svg>
)

export const IconExteriorTrain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2.5 13.5h13.6c1 0 1.6-.6 1.4-1.6l-.8-3.4c-.3-1.2-1.2-2-2.5-2H2.5" />
    <path d="M2.5 10h14.4" />
    <path d="M6 6.5V10M10.5 6.5V10" />
    <path d="M2 16h16" />
    <circle cx="6.5" cy="14.5" r="1" />
    <circle cx="13.5" cy="14.5" r="1" />
  </Svg>
)

// --- Seat / Camera / Dwell Icons ---

export const IconSeatSwitch: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M6.5 3.5v7.5h7.5v3.5" />
    <path d="M6.5 11v5.5M14 14.5v2" />
    <path d="M4.5 7.5h2" />
  </Svg>
)

export const IconRecenter: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="5.5" />
    <circle cx="10" cy="10" r="1.2" fill="currentColor" stroke="none" />
    <path d="M10 2.5V5M10 15v2.5M2.5 10H5M15 10h2.5" />
  </Svg>
)

export const IconHold: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M7.2 5v10M12.8 5v10" />
  </Svg>
)

export const IconDepart: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M6 4.5l9 5.5-9 5.5V4.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
  </Svg>
)

// --- Bottom-Right Action Icons ---

export const IconRouteAtlas: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7" />
    <ellipse cx="10" cy="10" rx="3.2" ry="7" />
    <path d="M3.3 10h13.4" />
  </Svg>
)

export const IconAudio: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 8h3l4-3.2v10.4l-4-3.2h-3V8z" />
    <path d="M13.5 7.2a4 4 0 010 5.6" />
    <path d="M15.7 5a7 7 0 010 10" />
  </Svg>
)

export const IconAudioMuted: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 8h3l4-3.2v10.4l-4-3.2h-3V8z" />
    <path d="M13.5 7.5l4 5M17.5 7.5l-4 5" />
  </Svg>
)

export const IconJournal: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.5 4.2h9.8a1.7 1.7 0 011.7 1.7v8.2a1.7 1.7 0 01-1.7 1.7H4.5V4.2z" />
    <path d="M7.2 4.2v11.6" />
    <path d="M9.8 8h3.6M9.8 11h2.8" />
  </Svg>
)

export const IconCabinMenu: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
    <circle cx="7" cy="6" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="13" cy="10" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="14" r="1.4" fill="currentColor" stroke="none" />
  </Svg>
)

// --- Terrain Glyphs (top-left place panel) ---

export const IconTerrainMountain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 16l5.5-9 3 4.5 2-3L18 16z" />
    <path d="M6 9.4l1.5 1.1 1.4-1" />
  </Svg>
)

export const IconTerrainHills: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 14c2.5-4 5.5-4 8 0" />
    <path d="M7.5 12c2.6-4.4 6.4-4.6 10.5 2" />
    <path d="M2 16h16" />
  </Svg>
)

export const IconTerrainPlain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 12.5h16" />
    <path d="M4 16l1-2.2M8 16l.6-2.2M12 16l-.6-2.2M16 16l-1-2.2" />
    <circle cx="13.5" cy="7" r="2" />
  </Svg>
)

export const IconTerrainDesert: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 15c3-3.5 6-3.5 9 0" />
    <path d="M8 12.3c3.2-3.6 6.8-3.6 10 1.2" />
    <circle cx="6" cy="6" r="1.8" />
  </Svg>
)

export const IconTerrainWater: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 8c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.2 4-.6" />
    <path d="M2 12c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.2 4-.6" />
    <path d="M2 16c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.2 4-.6" />
  </Svg>
)

export const IconTerrainForest: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M7 3l-4 7h2.5L3 14.5h8L8.5 10H11z" />
    <path d="M7 14.5V17" />
    <path d="M14 7l-3 5.5h6z" />
    <path d="M14 12.5V17" />
  </Svg>
)

export const IconTerrainCoast: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 5.5h3.5L8 11.5" />
    <path d="M2 13c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.2 4-.6" />
    <path d="M2 16.5c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.2 4-.6" />
  </Svg>
)

// --- Weather Glyphs (top-right readout) ---

export const IconWeatherClear: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="3.2" />
    <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
  </Svg>
)

export const IconWeatherNight: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M15.5 12.5A6.5 6.5 0 0 1 7.5 4.5a6.5 6.5 0 1 0 8 8z" />
  </Svg>
)

export const IconWeatherSnow: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M10 2.5v15M3.5 6.25l13 7.5M3.5 13.75l13-7.5" />
    <path d="M8 3.8l2 1.6 2-1.6M8 16.2l2-1.6 2 1.6" />
  </Svg>
)

export const IconWeatherRain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M5.5 11.5a3.5 3.5 0 0 1 .6-6.9 4.5 4.5 0 0 1 8.6 1.4 2.8 2.8 0 0 1-.2 5.5z" />
    <path d="M7 14l-.8 2.2M10.5 14l-.8 2.2M14 14l-.8 2.2" />
  </Svg>
)

export const IconWeatherMist: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 7h10M5 10.5h12M3 14h9" />
  </Svg>
)

export const IconNextStop: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 10h11" />
    <path d="M10.5 6l4 4-4 4" />
    <line x1="16.5" y1="6" x2="16.5" y2="14" />
  </Svg>
)

// --- Mijksenaar ISO Wayfinding Telemetry Pictograms ---

export const IconClock: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="6.8" />
    <path d="M10 6v4.2l2.8 1.8" />
  </Svg>
)

export const IconRegionPin: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M10 17s5.2-4.6 5.2-8.4a5.2 5.2 0 1 0-10.4 0C4.8 12.4 10 17 10 17z" />
    <circle cx="10" cy="8.6" r="1.7" />
  </Svg>
)

export const IconSpeedGauge: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.2 14.2a6.8 6.8 0 1 1 11.6 0" />
    <path d="M10 11.8l3.2-3.4" />
    <circle cx="10" cy="12" r="1.1" fill="currentColor" stroke="none" />
  </Svg>
)
