import {projectExtension} from '../editor/projectFile'
import { useEffect, useRef, useState, type PointerEvent as RP } from 'react'
import { Minus, Plus, Scan, ChevronDown, FileImage, PanelRight } from 'lucide-react'
import { useEditor } from '../editor/store'
import { render, layerCanvas } from '../editor/render'
import { box, bounds, paint, type Point, type Region } from '../editor/paint'
import { IconButton } from '../components/UI'
type Props = {
  zoom: number | null
  setZoom: (z: number | null) => void
  grid: boolean
  rulers: boolean
  region: Region | null
  select: (r: Region | null) => void
  textAt: (p: Point) => void
  notify: (s: string) => void
  toggleSide: () => void
}
export function Stage({
  zoom,
  setZoom,
  grid,
  rulers,
  region,
  select,
  textAt,
  notify,
  toggleSide,
}: Props) {
  const s = useEditor(),
    { doc, tool } = s
  const l = doc.layers.find((x) => x.id === s.selected)!
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<{
      points: Point[]
      pan: Point
      id: string
      start: Point
      doc: typeof doc
    } | null>(null)
  const [area, setArea] = useState({ w: 900, h: 700 }),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [points, setPoints] = useState<Point[]>([]),
    [zoomMenu, setZoomMenu] = useState(false)
  const fit = Math.max(
      0.02,
      Math.min((area.w - (area.w < 600 ? 48 : 112)) / doc.w, (area.h - 113) / doc.h, 1),
    ),
    scale = zoom ?? fit
  useEffect(() => {
    if (zoom === null) setPan({ x: 0, y: 0 })
  }, [zoom, doc.w, doc.h])
  useEffect(() => {
    const r = new ResizeObserver(([e]) =>
      setArea({ w: e.contentRect.width, h: e.contentRect.height }),
    )
    r.observe(stage.current!)
    return () => r.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    async function update() {
      await Promise.all([
        document.fonts.load('italic 54px "Instrument Serif"'),
        document.fonts.load('54px "Instrument Serif"'),
        document.fonts.load('500 20px "Inter Variable"'),
      ])
      const out = await render(doc, s.channel)
      if (live && canvas.current) {
        canvas.current.width = out.width
        canvas.current.height = out.height
        canvas.current.getContext('2d')!.drawImage(out, 0, 0)
      }
    }
    update().catch((e) => {
      if (live) notify(e.message)
    })
    return () => {
      live = false
    }
  }, [doc, s.channel, notify])
  const pos = (e: RP) => {
    const r = canvas.current!.getBoundingClientRect()
    return {
      x: Math.round(((e.clientX - r.left) * doc.w) / r.width),
      y: Math.round(((e.clientY - r.top) * doc.h) / r.height),
    }
  }
  async function down(e: RP<HTMLDivElement>) {
    if (e.button !== 0 || !canvas.current || busy.current) return
    const p = pos(e)
    if (tool === 'text') {
      textAt(p)
      return
    }
    if (tool === 'zoom') {
      setZoom(Math.max(0.03, Math.min(4, scale * (e.altKey ? 0.8 : 1.25))))
      return
    }
    if (tool === 'picker') {
      const v = canvas.current.getContext('2d')!.getImageData(p.x, p.y, 1, 1).data
      s.setUI({
        color: '#' + [...v.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join(''),
      })
      return
    }
    let id = l.id
    e.currentTarget.setPointerCapture(e.pointerId)
    const g = { points: [p], pan, id, start: { x: e.clientX, y: e.clientY }, doc }
    drag.current = g
    setPoints([p])
    if (tool === 'move' && s.autoSelect) {
      for (const item of [...doc.layers].reverse()) {
        if (
          !item.visible ||
          item.locked ||
          !item.opacity ||
          p.x < item.x ||
          p.y < item.y ||
          p.x >= item.x + item.w ||
          p.y >= item.y + item.h
        )
          continue
        const c = await layerCanvas(item)
        if (drag.current !== g) return
        if (c.getContext('2d')!.getImageData(p.x - item.x, p.y - item.y, 1, 1).data[3] > 12) {
          id = item.id
          g.id = id
          s.setUI({ selected: id, maskMode: false })
          break
        }
      }
    }
  }
  function move(e: RP) {
    const g = drag.current
    if (!g) return
    if (tool === 'hand') {
      setPan({ x: g.pan.x + e.clientX - g.start.x, y: g.pan.y + e.clientY - g.start.y })
      return
    }
    g.points.push(pos(e))
    setPoints([...g.points])
  }
  const busy = useRef(false)
  async function up(e: RP) {
    const g = drag.current
    if (!g) return
    drag.current = null
    setPoints([])
    const a = g.points[0],
      b = pos(e),
      item = doc.layers.find((v) => v.id === g.id)!
    if (b.x !== g.points.at(-1)!.x || b.y !== g.points.at(-1)!.y) g.points.push(b)
    if (tool === 'select' || tool === 'lasso') {
      select(
        Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 2
          ? null
          : tool === 'lasso'
            ? g.points
            : box(a, b),
      )
      return
    }
    if (tool === 'crop') {
      const r = bounds(box(a, b))
      const x = Math.max(0, r.x),
        y = Math.max(0, r.y),
        w = Math.min(doc.w, r.x + r.w) - x,
        h = Math.min(doc.h, r.y + r.h) - y
      if (w >= 2 && h >= 2) {
        s.commit(
          { ...doc, w, h, layers: doc.layers.map((z) => ({ ...z, x: z.x - x, y: z.y - y })) },
          'Кадрирование',
        )
        select(null)
        setZoom(null)
      }
      return
    }
    if (tool === 'hand') return
    if (item.locked) {
      notify('Слой заблокирован')
      return
    }
    if (tool === 'move') {
      if (a.x !== b.x || a.y !== b.y)
        s.change({ x: item.x + b.x - a.x, y: item.y + b.y - a.y }, 'Перемещение')
      return
    }
    busy.current = true
    try {
      const patch = await paint(
        item,
        tool,
        g.points,
        s.brush,
        s.color,
        region,
        s.maskMode,
        s.channel,
        s.strength,
      )
      const latest = useEditor.getState()
      if (latest.doc === g.doc)
        latest.commit(
          { ...doc, layers: doc.layers.map((v) => (v.id === item.id ? { ...v, ...patch } : v)) },
          s.maskMode ? 'Редактирование маски' : 'Рисование',
        )
    } catch (err) {
      notify(String(err))
    } finally {
      busy.current = false
    }
  }
  const a = points[0],
    b = points.at(-1)
  const outline =
    a && b && ['select', 'crop', 'lasso', 'shape'].includes(tool)
      ? tool === 'lasso'
        ? points
        : box(a, b)
      : region
  const step = Math.max(1, Math.round(100 / scale / 50) * 50),
    ticks = (len: number, offset: number) =>
      Array.from({ length: Math.ceil(len / (step * scale)) + 2 }, (_, i) => {
        const tick = i + Math.floor(-offset / (step * scale))
        return { val: tick * step, pos: offset + tick * step * scale }
      })
  const xOrigin = (area.w - doc.w * scale) / 2 + pan.x,
    yOrigin = (area.h - doc.h * scale) / 2 + pan.y - 12
  return (
    <main className="stage-column">
      <div className="docbar">
        <span className="doc-tab">
          <FileImage size={15} />
          {doc.name}
          <span className="suffix">{projectExtension}</span>
        </span>
        <button className="mobile-side" title="Панель слоёв" onClick={toggleSide}>
          <PanelRight size={18} />
        </button>
        <span className="docmode">RGB / 8</span>
      </div>
      <div className="stage-grid" data-rulers={rulers}>
        {rulers && (
          <>
            <div className="ruler-cap">px</div>
            <div className="ruler-top">
              {ticks(area.w, xOrigin).map((t) => (
                <span key={t.val} style={{ left: t.pos }}>
                  {t.val}
                </span>
              ))}
            </div>
            <div className="ruler-side">
              {ticks(area.h, yOrigin).map((t) => (
                <span key={t.val} style={{ top: t.pos }}>
                  {t.val}
                </span>
              ))}
            </div>
          </>
        )}
        <div
          ref={stage}
          className={'stage ' + (grid ? 'dots' : '')}
          onWheel={(e) => {
            if (!e.ctrlKey && !e.metaKey && zoom !== null)
              setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }))
          }}
        >
          <div
            className={'canvas-box tool-' + tool}
            style={{ width: doc.w * scale, height: doc.h * scale, left: xOrigin, top: yOrigin }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              drag.current = null
              setPoints([])
            }}
          >
            <canvas aria-label="Холст проекта" ref={canvas} />
            <svg className="overlay" viewBox={'0 0 ' + doc.w + ' ' + doc.h}>
              {outline && (
                <polygon
                  points={outline.map((p) => p.x + ',' + p.y).join(' ')}
                  fill={tool === 'shape' ? s.color : 'transparent'}
                  stroke="white"
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                  style={{ filter: 'drop-shadow(0 0 1px #111)' }}
                />
              )}
              {a && b && ['brush', 'eraser', 'gradient'].includes(tool) && (
                <polyline
                  fill="none"
                  stroke={tool === 'eraser' ? '#aaa' : s.color}
                  opacity=".7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={tool === 'gradient' ? 3 : s.brush}
                  points={points.map((p) => p.x + ',' + p.y).join(' ')}
                />
              )}
              {a && b && tool === 'move' && (
                <rect
                  x={l.x + b.x - a.x}
                  y={l.y + b.y - a.y}
                  width={l.w}
                  height={l.h}
                  fill="none"
                  stroke="#a4de64"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          </div>
          <div className="zoom-dock">
            <IconButton
              icon={Minus}
              label="Уменьшить"
              onClick={() => setZoom(Math.max(0.03, scale / 1.25))}
            />
            <button className="zoom-value" onClick={() => setZoomMenu(!zoomMenu)}>
              {Math.round(scale * 100)}% <ChevronDown size={12} />
            </button>
            <IconButton
              icon={Plus}
              label="Увеличить"
              onClick={() => setZoom(Math.min(4, scale * 1.25))}
            />
            <i />
            <IconButton
              icon={Scan}
              label="Вписать в окно"
              onClick={() => {
                setZoom(null)
                setPan({ x: 0, y: 0 })
              }}
            />
            {zoomMenu && (
              <div className="zoom-choices">
                {[0.25, 0.5, 1, 2].map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      setZoom(v)
                      setZoomMenu(false)
                    }}
                  >
                    {v * 100}%
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
