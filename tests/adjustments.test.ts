import { expect, it } from 'vitest'
import { neutral, applyLevels, validLevels } from '../src/editor/adjustments'
it('сохраняет пиксели при нейтральной коррекции', () => {
  const d = new Uint8ClampedArray([17, 52, 229, 37])
  applyLevels(d, neutral)
  expect([...d]).toEqual([17, 52, 229, 37])
})
it('применяет границы уровней и сохраняет альфа-канал', () => {
  const d = new Uint8ClampedArray([20, 80, 200, 17])
  applyLevels(d, { ...neutral, black: 20, white: 200 })
  expect([...d]).toEqual([0, 85, 255, 17])
})
it('отклоняет инвертированный диапазон', () =>
  expect(validLevels({ ...neutral, black: 200, white: 120 })).toBe(false))
