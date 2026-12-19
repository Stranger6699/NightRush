import assert from 'node:assert/strict'
import test from 'node:test'
import { renderBudget, renderSize } from '../src/graphics/renderBudget'

test('Android auto limits the first frame and still allows adaptive downscaling', () => {
  const budget = renderBudget('auto', true, 4, true)
  assert.equal(budget.detail, 'low')
  assert.equal(budget.samples, 0)
  const size = (scale: number) => renderSize(960, 540, 3, budget.pixels, 8192, scale)
  assert.deepEqual(size(1), { w: 1280, h: 720 })
  assert.deepEqual(size(0.75), { w: 960, h: 540 })
})

test('manual quality overrides Android auto and desktop keeps its adaptive sampling', () => {
  for (const grade of ['low', 'medium', 'high', 'ultra'] as const) {
    const budget = renderBudget(grade, true, 4, false)
    assert.equal(budget.detail, grade)
    assert.deepEqual(budget, renderBudget(grade, false, 4, true))
  }
  assert.equal(renderBudget('ultra', true, 0, false).samples, 0)
  assert.deepEqual(renderBudget('auto', false, 4, true), { detail: 'auto', pixels: 2250000, samples: 2 })
  assert.equal(renderBudget('auto', false, 4, false).samples, 0)
})

test('wide and portrait targets respect the device limit even on ultra', () => {
  const { pixels } = renderBudget('ultra', true, 4, false)
  assert.deepEqual(renderSize(1440, 630, 3, pixels, 2048, 1), { w: 2048, h: 896 })
  assert.deepEqual(renderSize(630, 1440, 3, pixels, 2048, 1), { w: 896, h: 2048 })
})
