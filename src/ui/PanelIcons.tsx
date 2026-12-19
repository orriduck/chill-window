import React from 'react'
import { Svg, type HudIconProps } from './HudIcons'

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

export const IconTrackPiano: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
    <path d="M6.25 4.5v11M10 4.5v11M13.75 4.5v11" />
    <path d="M5 4.5v5M8.75 4.5v5M15 4.5v5" strokeWidth="2.2" />
  </Svg>
)

export const IconTrackRhodes: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="10" width="15" height="6" rx="1.2" />
    <path d="M6.25 10v6M10 10v6M13.75 10v6" />
    <path d="M3 6c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0" />
  </Svg>
)

export const IconTrackStrings: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M7 3v14M10 3v14M13 3v14" />
    <path d="M3 12.5l14-5" />
  </Svg>
)

export const IconTrackPulse: React.FC<HudIconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 13v3M7.25 9.5v6.5M11 6v10M14.75 10.5v5.5" />
    <circle cx="16.5" cy="5" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
)
