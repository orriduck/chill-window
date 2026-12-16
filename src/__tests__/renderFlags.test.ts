import { describe, expect, it } from 'vitest'
import { parseRenderFlags } from '../core/renderFlags'

describe('parseRenderFlags', () => {
  it('reads known flags from ?fx= and ignores the rest', () => {
    expect([...parseRenderFlags('?fx=gtao,aerial,bogus')].sort()).toEqual(['aerial', 'gtao'])
    expect(parseRenderFlags('?debug=1').size).toBe(0)
  })
})
