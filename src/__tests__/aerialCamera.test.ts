import { describe, expect, it } from 'vitest'
import { resolveCameraMode } from '../store/trainStore'
import { resolveShortcutAction } from '../ui/keyboardShortcuts'
import { AERIAL_BACK_M, AERIAL_HEIGHT_M } from '../camera/CameraRig'
import { RENDER_CAMERA_FAR_M } from '../engine/RenderFoundation'

describe('aerial reference camera', () => {
  it('is a persisted camera mode on key 4', () => {
    expect(resolveCameraMode('aerial')).toBe('aerial')
    expect(resolveShortcutAction({ key: '4' })).toBe('view-aerial')
  })

  it('keeps the train and the far terrain ring inside the far plane', () => {
    expect(Math.hypot(AERIAL_BACK_M, AERIAL_HEIGHT_M)).toBeLessThan(2500)
    expect(Math.hypot(AERIAL_BACK_M + 5200, AERIAL_HEIGHT_M)).toBeLessThan(RENDER_CAMERA_FAR_M)
  })
})
