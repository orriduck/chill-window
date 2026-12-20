import React from 'react'
import { VIEWPOINT_FADE_TIMINGS, type ViewpointProfileId } from '../core/viewpointProfiles'

export interface ViewpointFadeOverlayProps {
  active: boolean
  profileId: ViewpointProfileId
}

/**
 * Calm dark-slate cross-viewpoint fade veil (`180–250 ms` total fade-out -> atomic switch -> fade-in).
 * Pure opacity compositor layer (zero layout thrash) that honors `prefers-reduced-motion`.
 */
export const ViewpointFadeOverlay: React.FC<ViewpointFadeOverlayProps> = ({ active, profileId }) => {
  const durationMs = active ? VIEWPOINT_FADE_TIMINGS.fadeOutMs : VIEWPOINT_FADE_TIMINGS.fadeInMs
  return (
    <div
      className={`viewpoint-fade-veil ${active ? 'active' : ''}`}
      data-viewpoint-fade={active ? 'active' : 'idle'}
      data-viewpoint-profile={profileId}
      style={{ transitionDuration: `${durationMs}ms` }}
      aria-hidden="true"
    />
  )
}
