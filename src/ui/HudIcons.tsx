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
    strokeWidth="1.35"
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
    <rect x="2" y="3.5" width="16" height="13" rx="3.5" />
    <path d="M2 12.5h3l2.5-2.8 2.1 2.2 3.4-4 5 5.6" />
    <circle cx="6" cy="7.3" r=".9" fill="currentColor" stroke="none" />
  </Svg>
)

export const IconExteriorTrain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 6h9.2c2.5 0 3.5.9 4.7 2.9l1.9 3.3a1 1 0 0 1-.9 1.5H2" />
    <path d="M2 9.8h14.4M6 6v3.8M11 6v3.8M2 16.3h16" />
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
    <path d="M4.8 3.2v13.6M15.2 3.2v13.6" strokeWidth="1.75" />
  </Svg>
)

export const IconDepart: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 3 17 10 4 17Z" />
  </Svg>
)

// --- Bottom-Right Action Icons ---

export const IconRouteAtlas: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 4.8 7.7 3l4.6 1.8L17 3v12.2L12.3 17l-4.6-1.8L3 17ZM7.7 3v12.2M12.3 4.8V17" />
  </Svg>
)

export const IconAudio: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 8h3l5-4v12l-5-4H2z" />
    <path d="M13 7a4.4 4.4 0 0 1 0 6M15.6 4.7a7.9 7.9 0 0 1 0 10.6" />
  </Svg>
)

export const IconAudioMuted: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 8h3l5-4v12l-5-4H2z" />
    <path d="M13.4 7.7 18 12.3M18 7.7l-4.6 4.6" />
  </Svg>
)

export const IconJournal: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M5.5 3h11v14h-11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3.5 15a2 2 0 0 1 2-2h11M7.5 7h5" />
  </Svg>
)

export const IconCabinMenu: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 6.2h3.5m4 0H18M2 13.8h8.5m4 0H18" />
    <circle cx="7.5" cy="6.2" r="2" />
    <circle cx="12.5" cy="13.8" r="2" />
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
    <circle cx="10" cy="10" r="3.75" />
    <path d="M10 1v2.1M10 16.9V19M1 10h2.1M16.9 10H19M3.6 3.6l1.5 1.5M14.9 14.9l1.5 1.5M3.6 16.4l1.5-1.5M14.9 5.1l1.5-1.5" />
  </Svg>
)

export const IconWeatherNight: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M17.4 11.6A7.6 7.6 0 0 1 8.4 2.6a7.55 7.55 0 1 0 9 9Z" />
  </Svg>
)

export const IconWeatherSnow: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M10 1.5v17M2.6 5.75l14.8 8.5M2.6 14.25l14.8-8.5" />
    <path d="M7.7 3.1 10 5l2.3-1.9M7.7 16.9 10 15l2.3 1.9" />
  </Svg>
)

export const IconWeatherRain: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M5 11.7a3.1 3.1 0 0 1 .1-6.2 5 5 0 0 1 9.6 1 2.6 2.6 0 1 1 .4 5.2Z" />
    <path d="M7 14.5l-1 2.8M11 14.5l-1 2.8M15 14.5l-1 2.8" />
  </Svg>
)

export const IconWeatherMist: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2.5 6h12M5.5 10h12M2.5 14h12" />
  </Svg>
)

export const IconNextStop: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 10h15m-6.1-6.1L17 10l-6.1 6.1" />
  </Svg>
)

// --- Journey instruments ---

export const IconClock: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7.7" />
    <path d="M10 5.3V10l3.3 2" />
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
    <path d="M3.1 14.8a7.8 7.8 0 1 1 13.8 0M10 12l4-4.5" />
    <circle cx="10" cy="12" r="1.05" fill="currentColor" stroke="none" />
  </Svg>
)
