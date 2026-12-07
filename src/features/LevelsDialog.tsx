import { useEffect, useRef, useState } from 'react'
import { Modal } from '../components/UI'
import { useEditor } from '../editor/store'
import { neutral, applyLevels, type Levels } from '../editor/adjustments'
import { layerCanvas, surface } from '../editor/render'
export function LevelsDialog({ close }: { close: () => void }) {
  const s = useEditor(),
    l = s.doc.layers.find((a) => a.id === s.selected)!
  const [v, set] = useState(l.levels ?? neutral),
    [source, setSource] = useState<HTMLCanvasElement | null>(null),
    [error, setError] = useState(''),
    ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    layerCanvas({ ...l, levels: undefined })
      .then((c) => {
        const scale = Math.min(500 / c.width, 240 / c.height, 1),
          small = surface(
            Math.max(1, Math.round(c.width * scale)),
            Math.max(1, Math.round(c.height * scale)),
          )
        small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height)
        if (live) setSource(small)
      })
      .catch((e) => setError(e.message))
    return () => {
      live = false
    }
  }, [l])
  useEffect(() => {
    if (!source || !ref.current) return
    const dest = ref.current
    dest.width = source.width
    dest.height = source.height
    const d = source.getContext('2d')!.getImageData(0, 0, source.width, source.height)
    applyLevels(d.data, v)
    dest.getContext('2d')!.putImageData(d, 0, 0)
  }, [source, v])
  const range = (k: keyof Levels, name: string, min: number, max: number, step: number) => (
    <label>
      {name}
      <span>{v[k]}</span>
      <input
        aria-label={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={v[k]}
        onChange={(e) => set({ ...v, [k]: +e.target.value })}
      />
    </label>
  )
  return (
    <Modal title="Уровни и цвет" close={close}>
      <form
        className="levels"
        onSubmit={(e) => {
          e.preventDefault()
          s.change({ levels: v }, 'Уровни и цвет')
          close()
        }}
      >
        <canvas className="preview" ref={ref} />
        <small>Предпросмотр слоя «{l.name}»</small>
        {range('black', 'Точка чёрного', 0, v.white - 1, 1)}
        {range('white', 'Точка белого', v.black + 1, 255, 1)}
        {range('gamma', 'Гамма', 0.1, 4, 0.05)}
        {range('saturation', 'Насыщенность', 0, 200, 1)}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="plain-btn" onClick={() => set(neutral)}>
            Сбросить
          </button>
          <button className="primary" disabled={l.locked}>
            Применить
          </button>
        </footer>
      </form>
    </Modal>
  )
}
