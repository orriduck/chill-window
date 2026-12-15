import React from 'react'

export interface HudIconProps {
  size?: number
  className?: string
}

const Svg: React.FC<{ size?: number; className?: string; children: React.ReactNode }> = ({
  size = 16,
  className,
  children
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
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

export const IconPlatformView: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M2.5 6.5L10 3.5l7.5 3" />
    <path d="M5.5 6.5V14M14.5 6.5V14" />
    <path d="M2 14h16" />
    <path d="M3.5 16.5h13" />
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
    <path d="M6.5 5l8 5-8 5V5z" />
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

// --- Carriage Icons (02 · 04 · 05 · 07) ---

export const IconCarLounge: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M5.5 4.5v6.5h9V7.5" />
    <path d="M4 11h12v3.5H4V11z" />
    <path d="M6 14.5v2M14 14.5v2" />
  </Svg>
)

export const IconCarSleeper: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 4v12.5M16.5 6v10.5" />
    <path d="M3.5 8.5h13M3.5 13.5h13" />
    <path d="M5.5 6.8h3M5.5 11.8h3" />
  </Svg>
)

export const IconCarDeluxe: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 13.5V7.5a1.5 1.5 0 011.5-1.5h11A1.5 1.5 0 0117 7.5v6" />
    <path d="M2.5 13.5h15v2.5M2.5 13.5V16" />
    <path d="M5.5 10.5h3.5v3H5.5zM11 10.5h3.5v3H11z" />
  </Svg>
)

export const IconCarBistro: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.5 7h8.5v4.5a3.5 3.5 0 01-3.5 3.5H8a3.5 3.5 0 01-3.5-3.5V7z" />
    <path d="M13 8h1.8a1.7 1.7 0 010 3.4H13" />
    <path d="M3.5 16.5h11" />
  </Svg>
)

// --- 6 Cabin Prop Icons ---

export const IconPropSpeaker: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <rect x="4" y="4.5" width="12" height="11" rx="2.2" />
    <circle cx="10" cy="10" r="3" />
    <circle cx="10" cy="10" r="0.9" fill="currentColor" stroke="none" />
  </Svg>
)

export const IconPropThrow: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.5 6.5c2-1.5 4.5-1.5 6.5 0s4.5 1.5 4.5 0v7.5c-1.5 1.2-3.5 1.2-5.5 0s-3.5-1.2-5.5 0V6.5z" />
    <path d="M4.5 10.5c2-1.2 4-1.2 5.5 0s3.5 1.2 5.5 0" />
  </Svg>
)

export const IconPropLamp: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M6 10a4 4 0 018 0H6z" />
    <path d="M7.5 10v4.5h5V10" />
    <path d="M6.5 16h7" />
    <path d="M8 6.2a2 2 0 014 0" />
  </Svg>
)

export const IconPropPlant: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M10 15.5V7.5" />
    <path d="M10 11.5C7 11.2 5.2 9.2 5 6.5c2.6.2 4.6 1.8 5 5z" />
    <path d="M10 9.5c2.6-.3 4.5-2 4.8-4.5-2.5.2-4.3 1.7-4.8 4.5z" />
    <path d="M7 15.5h6" />
  </Svg>
)

export const IconPropLaptop: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <rect x="4.5" y="5" width="11" height="7.8" rx="1.2" />
    <path d="M2.5 15h15" />
  </Svg>
)

// --- Timer / Sound / Utility Icons ---

export const IconTimer: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="10.5" r="6" />
    <path d="M10 7.2v3.3l2.2 1.6" />
    <path d="M8.5 2.8h3" />
  </Svg>
)

export const IconRails: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M7 3.5L4.5 16.5M13 3.5l2.5 13" />
    <path d="M6.2 7h7.6M5.5 10.5h9M4.8 14h10.4" />
  </Svg>
)

export const IconMusic: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M8 14.5V5.5l7.5-1.5v8.8" />
    <circle cx="6.2" cy="14.5" r="1.8" />
    <circle cx="13.7" cy="12.8" r="1.8" />
  </Svg>
)

export const IconClose: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
  </Svg>
)
