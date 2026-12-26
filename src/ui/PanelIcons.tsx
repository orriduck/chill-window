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
