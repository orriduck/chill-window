import React from 'react'
import { IconHold } from './HudIcons'

/** Older hosts without the pause hook keep their existing options menu. */
export const StandbyEntry: React.FC<{ onEnter?: () => void }> = ({ onEnter }) => onEnter ? (
  <button type="button" className="standby-entry" data-testid="standby-entry" onClick={onEnter}>
    <IconHold size={17} />
    <span><strong>Standby view</strong><small>Keep travelling with the screen at rest</small></span>
  </button>
) : null
