import {imageUrl} from './projectFile'
import { applyLevels } from './adjustments'
import type { Channel, Doc, Layer } from './model'
export function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const images = new Map<string, Promise<HTMLImageElement>>()
export function imageFor(src: string) {
  let image = images.get(src)
  if (!image) {
    image = new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image()
      im.onload = () => resolve(im)
      im.onerror = () => {
        images.delete(src)
        reject(Error('Не удалось прочитать изображение'))
      }
      im.src = imageUrl(src)
    })
    if (images.size >= 40) images.delete(images.keys().next().value!)
    images.set(src, image)
  }
  return image
}
function marks(c: CanvasRenderingContext2D, w: number, h: number) {
  c.save()
  c.scale(w / 1600, h / 1200)
  c.fillStyle = c.strokeStyle = '#fff9ea'
  c.lineWidth = 2
  c.font = '500 20px "Inter Variable", sans-serif'
  c.letterSpacing = '4px'
  c.fillText('FIELDWORK SERIES', 84, 99)
  c.textAlign = 'right'
  c.fillText('FIG. 01', 1516, 99)
  c.textAlign = 'left'
  c.font = '500 18px "Inter Variable", sans-serif'
  c.letterSpacing = '5px'
  c.fillText('A PHOTOGRAPHIC STUDY', 87, 827)
  c.beginPath()
  c.moveTo(87, 1051)
  c.lineTo(1513, 1051)
  c.stroke()
  c.font = '500 19px "Inter Variable", sans-serif'
  c.letterSpacing = '3px'
  c.fillText('SWISS ALPS', 87, 1112)
  c.textAlign = 'right'
  c.fillText('46°35′ N   12°17′ E', 1513, 1112)
  c.restore()
}
export async function layerCanvas(l: Layer, masked = true) {
  const c = surface(l.w, l.h),
    ctx = c.getContext('2d')!
  if (l.kind === 'text') {
    const size = l.size ?? 72
    ctx.fillStyle = l.color ?? '#ffffff'
    ctx.font = (l.italic ? 'italic ' : '') + size + 'px "Instrument Serif", Georgia, serif'
    ctx.textBaseline = 'top'
    ;(l.text ?? '').split('\n').forEach((line, i) => ctx.fillText(line, 0, i * size * 1.04))
  } else if (l.kind === 'fill') {
    ctx.fillStyle = l.color ?? '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
  } else if (l.kind === 'mark') marks(ctx, l.w, l.h)
  else if (l.src) {
    const im = await imageFor(l.src)
    if (l.kind === 'photo') {
      const k = Math.max(l.w / im.width, l.h / im.height)
      ctx.drawImage(
        im,
        (l.w - im.width * k) / 2,
        (l.h - im.height * k) / 2,
        im.width * k,
        im.height * k,
      )
    } else ctx.drawImage(im, 0, 0, l.w, l.h)
  }
  if (l.levels) {
    const d = ctx.getImageData(0, 0, l.w, l.h)
    applyLevels(d.data, l.levels)
    ctx.putImageData(d, 0, 0)
  }
  if (masked && l.mask) {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(await imageFor(l.mask), 0, 0, l.w, l.h)
  }
  return c
}
export const channelIndex = (c: Exclude<Channel, 'RGB'>) => ({ R: 0, G: 1, B: 2, A: 3 })[c]
export function isolate(bytes: Uint8ClampedArray, ch: Exclude<Channel, 'RGB'>) {
  const idx = channelIndex(ch)
  for (let i = 0; i < bytes.length; i += 4) {
    const v = bytes[i + idx]
    bytes[i] = bytes[i + 1] = bytes[i + 2] = v
    bytes[i + 3] = 255
  }
}
export async function render(doc: Doc, channel: Channel = 'RGB') {
  const out = surface(doc.w, doc.h),
    c = out.getContext('2d')!
  for (const l of doc.layers) {
    if (!l.visible || !l.opacity) continue
    c.globalAlpha = l.opacity / 100
    c.globalCompositeOperation = l.blend
    c.drawImage(await layerCanvas(l), l.x, l.y)
  }
  if (channel !== 'RGB') {
    const d = c.getImageData(0, 0, doc.w, doc.h)
    isolate(d.data, channel)
    c.putImageData(d, 0, 0)
  }
  return out
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function blobOf(c: HTMLCanvasElement, mime = 'image/png', quality = 0.93) {
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error('Ошибка кодирования'))), mime, quality),
  )
}
export function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(Error('Ошибка чтения файла'))
    r.readAsDataURL(file)
  })
}
