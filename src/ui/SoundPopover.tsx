import React from 'react'
import { useTrainStore } from '../store/trainStore'
import { RADIO_CHANNELS, type RadioChannelId } from '../audio/radioChannels'
import { IconAudio, IconAudioMuted } from './HudIcons'
import { SelectedShape } from './SelectedShape'
import {
  IconClose,
  IconMusic,
  IconRails,
  IconTrackPiano,
  IconTrackPulse,
  IconTrackRhodes,
  IconTrackStrings
} from './PanelIcons'

const TRACK_ICONS: Record<RadioChannelId, React.FC<{ size?: number }>> = {
  'felt-piano': IconTrackPiano,
  'alpine-rhodes': IconTrackRhodes,
  'nocturne-strings': IconTrackStrings,
  'minimalist-pulse': IconTrackPulse
}

const TRACK_SHORT: Record<RadioChannelId, string> = {
  'felt-piano': 'Piano',
  'alpine-rhodes': 'Rhodes',
  'nocturne-strings': 'Strings',
  'minimalist-pulse': 'Pulse'
}

export const SoundPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const railsVolume = useTrainStore((s) => s.railsVolume)
  const radioVolume = useTrainStore((s) => s.radioVolume)
  const radioChannel = useTrainStore((s) => s.radioChannel)
  const actions = useTrainStore((s) => s.actions)

  const setRailsVolume = useTrainStore((s) => s.setRailsVolume)
  const setRadioVolume = useTrainStore((s) => s.setRadioVolume)

  return (
    <div
      className="nordic-sheet sound-drawer compact-drawer solari-popover solari-popover-audio"
      role="dialog"
      aria-label="Sound and Music"
    >
      <div className="compact-drawer-bar">
        <span className="sign-category"><IconMusic size={23} /></span>
        <span className="popover-title">Sound</span>
        <button
          className={`compact-toggle-chip ${!audioMuted ? 'active' : ''}`}
          onClick={() => actions.toggleAudio?.()}
          aria-pressed={!audioMuted}
          aria-label={audioMuted ? 'Unmute Audio' : 'Mute Audio'}
          title={audioMuted ? 'Audio Muted' : 'Audio Active'}
        >
          <span key={String(audioMuted)} className="swap-in">
            {audioMuted ? <IconAudioMuted size={14} /> : <IconAudio size={14} />}
            {audioMuted ? 'Muted' : 'Sound On'}
          </span>
        </button>
        <button className="compact-close-btn" onClick={onClose} aria-label="Close Sound">
          <IconClose size={14} />
        </button>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" title="Rails & Environment">
          <IconRails size={15} />
        </span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={railsVolume}
          aria-valuetext={`${Math.round(railsVolume * 100)}%`}
          aria-label="Rails and Environment Volume"
          onChange={(e) => setRailsVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(railsVolume * 100)}%</span>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" title="Background Music">
          <IconMusic size={15} />
        </span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={radioVolume}
          aria-valuetext={`${Math.round(radioVolume * 100)}%`}
          aria-label="Background Music Volume"
          onChange={(e) => setRadioVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(radioVolume * 100)}%</span>
      </div>

      <div className="compact-divider" />

      <div className="popover-section-label">Background Music</div>
      <div className="compact-radio-grid" role="group" aria-label="Background Music">
        <SelectedShape value={radioChannel} />
        {RADIO_CHANNELS.map((ch) => {
          const on = radioChannel === ch.id
          const TrackIcon = TRACK_ICONS[ch.id]
          return (
            <button
              key={ch.id}
              aria-pressed={on}
              aria-label={ch.label}
              title={`${ch.label} · ${ch.tagline}`}
              data-track={ch.id}
              data-pick={ch.id}
              className={`compact-chip-btn compact-track-btn ${on ? 'active' : ''}`}
              onClick={() => actions.toggleBackgroundTrack?.(ch.id)}
            >
              <TrackIcon size={14} />
              <span className="compact-track-name">{TRACK_SHORT[ch.id]}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
