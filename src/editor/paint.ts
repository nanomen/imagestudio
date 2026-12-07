import { channelIndex, imageFor, layerCanvas, surface } from './render'
import type { Channel, Layer, Tool } from './model'
export type Point = { x: number; y: number }
export type Region = Point[]
export function box(a: Point, b: Point): Region {
  return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
}
export function bounds(pts: Point[]) {
  const x = Math.min(...pts.map((p) => p.x)),
    y = Math.min(...pts.map((p) => p.y))
  return { x, y, w: Math.max(...pts.map((p) => p.x)) - x, h: Math.max(...pts.map((p) => p.y)) - y }
}
function path(c: CanvasRenderingContext2D, pts: Point[]) {
  c.beginPath()
  c.moveTo(pts[0].x, pts[0].y)
  for (const p of pts.slice(1)) c.lineTo(p.x, p.y)
}
function draw(c: CanvasRenderingContext2D, tool: Tool, pts: Point[], brush: number, color: string) {
  const first = pts[0],
    last = pts.at(-1)!
  c.fillStyle = c.strokeStyle = color
  if (tool === 'gradient') {
    if (first.x === last.x && first.y === last.y) return
    const g = c.createLinearGradient(first.x, first.y, last.x, last.y)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(-100000, -100000, 200000, 200000)
  } else if (tool === 'shape') {
    c.fillRect(first.x, first.y, last.x - first.x, last.y - first.y)
  } else {
    c.lineWidth = brush
    c.lineCap = c.lineJoin = 'round'
    if (pts.length === 1) {
      c.beginPath()
      c.arc(first.x, first.y, brush / 2, 0, Math.PI * 2)
      c.fill()
    } else {
      path(c, pts)
      c.stroke()
    }
  }
}
export async function paint(
  l: Layer,
  tool: Tool,
  pts: Point[],
  brush: number,
  color: string,
  selection: Region | null,
  mask: boolean,
  ch: Channel,
  strength: number,
): Promise<Partial<Layer>> {
  const out = mask ? surface(l.w, l.h) : await layerCanvas({ ...l, levels: undefined }, false)
  const ctx = out.getContext('2d')!
  if (mask && l.mask) ctx.drawImage(await imageFor(l.mask), 0, 0, l.w, l.h)
  const channel = !mask && ch !== 'RGB'
  const target = channel ? surface(l.w, l.h).getContext('2d')! : ctx
  target.save()
  target.globalAlpha = strength / 100
  target.translate(-l.x, -l.y)
  if (selection) {
    path(target, selection)
    target.closePath()
    target.clip()
  }
  if (tool === 'eraser' && !channel) target.globalCompositeOperation = 'destination-out'
  draw(target, tool, pts, brush, mask || channel ? '#ffffff' : color)
  target.restore()
  if (channel) {
    const original = ctx.getImageData(0, 0, l.w, l.h),
      stroke = target.getImageData(0, 0, l.w, l.h),
      idx = channelIndex(ch)
    const value =
      tool === 'eraser' ? 0 : idx === 3 ? 255 : parseInt(color.slice(1 + idx * 2, 3 + idx * 2), 16)
    for (let i = 0; i < original.data.length; i += 4) {
      const a = stroke.data[i + 3] / 255
      original.data[i + idx] = Math.round(original.data[i + idx] * (1 - a) + value * a)
    }
    ctx.putImageData(original, 0, 0)
  }
  return mask ? { mask: out.toDataURL() } : { kind: 'paint', src: out.toDataURL() }
}
