import { bounds, box, type Region } from './paint'
import { layer, type Doc, type Layer } from './model'
import { layerCanvas, surface } from './render'
export async function selectedPixels(
  doc: Doc,
  current: Layer,
  selection: Region | null,
  clear = false,
) {
  const region = selection ?? box({ x: 0, y: 0 }, { x: doc.w, y: doc.h })
  const r = bounds(region),
    x = Math.max(0, r.x),
    y = Math.max(0, r.y),
    width = Math.min(doc.w, r.x + r.w) - x,
    height = Math.min(doc.h, r.y + r.h) - y
  if (width < 1 || height < 1) throw Error('Выделение за пределами холста')
  const c = clear
    ? await layerCanvas({ ...current, levels: undefined }, false)
    : surface(width, height)
  const ctx = c.getContext('2d')!
  ctx.save()
  ctx.translate(clear ? -current.x : -x, clear ? -current.y : -y)
  ctx.beginPath()
  ctx.moveTo(region[0].x, region[0].y)
  for (const p of region.slice(1)) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.clip()
  if (clear) ctx.clearRect(x, y, width, height)
  else ctx.drawImage(await layerCanvas(current), current.x, current.y)
  ctx.restore()
  return clear
    ? { ...current, kind: 'paint' as const, src: c.toDataURL() }
    : layer('paint', current.name + ' · фрагмент', width, height, { x, y, src: c.toDataURL() })
}
