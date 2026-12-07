import { beforeEach, describe, expect, it } from 'vitest'
import { demo, layer, parseProject } from '../src/editor/model'
import { useEditor } from '../src/editor/store'
import { isolate } from '../src/editor/render'
import { bounds, box } from '../src/editor/paint'
const state = useEditor.getState
beforeEach(() => state().reset(demo()))
describe('формат документа', () => {
  it('сохраняет независимые свойства слоёв', () => {
    const d = demo()
    expect(parseProject(JSON.parse(JSON.stringify(d)))).toEqual(d)
  })
  it.each([-1, 0, 4097, 1.2])('отклоняет недопустимую ширину %d', (w) =>
    expect(() => parseProject({ ...demo(), w })).toThrow(),
  )
  it('отклоняет повторный ID', () => {
    const d = demo()
    d.layers.push(d.layers[0])
    expect(() => parseProject(d)).toThrow()
  })
  it('отклоняет внешний источник', () => {
    const d = demo()
    d.layers[1].src = 'https://example.com/1.jpg'
    expect(() => parseProject(d)).toThrow()
  })
})
describe('операции редактора', () => {
  it('отменяет и повторяет изменения без мутации снимков', () => {
    const old = state().doc
    state().change({ x: 25 }, 'Сдвиг')
    state().goto(0)
    expect(state().doc).toEqual(old)
    state().goto(1)
    expect(state().doc.layers.at(-1)?.x).toBe(25)
  })
  it('отбрасывает историю после создания новой ветви', () => {
    state().duplicate()
    state().goto(0)
    state().change({ name: 'Другой' }, 'Имя')
    expect(state().entries).toHaveLength(2)
    expect(state().doc.layers).toHaveLength(5)
  })
  it('защищает заблокированный слой', () => {
    const bg = state().doc.layers[0]
    state().setUI({ selected: bg.id })
    state().change({ x: 100 }, 'Сдвиг')
    state().remove()
    expect(state().doc.layers[0]).toEqual(bg)
  })
  it('переставляет и дублирует слой с новым ID', () => {
    const source = state().selected
    state().duplicate()
    const copy = state().selected
    expect(copy).not.toBe(source)
    state().reorder(copy, source)
    expect(state().doc.layers.at(-2)?.id).toBe(copy)
  })
  it('обновляет выбор после удаления', () => {
    state().add(layer('paint', 'Пустой', 40, 40))
    state().remove()
    expect(state().doc.layers.some((l) => l.id === state().selected)).toBe(true)
  })
  it('показывает канал в градациях серого', () => {
    const px = new Uint8ClampedArray([20, 30, 40, 100])
    isolate(px, 'B')
    expect([...px]).toEqual([40, 40, 40, 255])
  })
  it('строит выделение в обратном направлении', () =>
    expect(bounds(box({ x: 5, y: 3 }, { x: 1, y: 1 }))).toEqual({ x: 1, y: 1, w: 4, h: 2 }))
})
