import { describe, expect, it } from 'vitest'
import { resolveShortcutAction } from '../ui/keyboardShortcuts'
import { FAR_VIEW_BACK_M, FAR_VIEW_HEIGHT_M } from '../camera/CameraRig'
import { RENDER_CAMERA_FAR_M } from '../engine/RenderFoundation'

describe('fixed far exterior camera', () => {
  it('stays on key 2 with no fourth view key', () => {
    expect(resolveShortcutAction({ key: '2' })).toBe('view-exterior')
    expect(resolveShortcutAction({ key: '4' })).toBeNull()
  })

  it('keeps the train and the far terrain ring inside the far plane', () => {
    expect(Math.hypot(FAR_VIEW_BACK_M, FAR_VIEW_HEIGHT_M)).toBeLessThan(2500)
    expect(Math.hypot(FAR_VIEW_BACK_M + 5200, FAR_VIEW_HEIGHT_M)).toBeLessThan(RENDER_CAMERA_FAR_M)
  })
})
