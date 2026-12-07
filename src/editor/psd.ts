import { readPsd, writePsd, type Layer as PsdLayer, type BlendMode } from 'ag-psd'
import { blends, layer, type Doc, type Blend } from './model'
import { layerCanvas, render, surface, imageFor } from './render'
function maskPixels(canvas: HTMLCanvasElement, exporting: boolean) {
  const ctx = canvas.getContext('2d')!,
    d = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < d.data.length; i += 4) {
    const source = exporting ? d.data[i + 3] : d.data[i]
    d.data[i] = d.data[i + 1] = d.data[i + 2] = exporting ? source : 255
    d.data[i + 3] = exporting ? 255 : source
  }
  ctx.putImageData(d, 0, 0)
}
export async function exportPSD(doc: Doc) {
  const children: PsdLayer[] = []
  for (const l of doc.layers) {
    const item: PsdLayer = {
      name: l.name,
      left: l.x,
      top: l.y,
      opacity: l.opacity / 100,
      hidden: !l.visible,
      blendMode: (l.blend === 'source-over' ? 'normal' : l.blend.replaceAll('-', ' ')) as BlendMode,
      canvas: await layerCanvas(l, false),
    }
    if (l.mask) {
      const c = surface(l.w, l.h)
      c.getContext('2d')!.drawImage(await imageFor(l.mask), 0, 0, l.w, l.h)
      maskPixels(c, true)
      item.mask = { canvas: c, left: l.x, top: l.y, defaultColor: 255 }
    }
    children.push(item)
  }
  return new Blob(
    [writePsd({ width: doc.w, height: doc.h, children, canvas: await render(doc) })],
    { type: 'image/vnd.adobe.photoshop' },
  )
}
export async function importPSD(file: File): Promise<Doc> {
  const buffer = await file.arrayBuffer(),
    header = new DataView(buffer)
  if (
    header.byteLength < 26 ||
    header.getUint32(0) !== 0x38425053 ||
    header.getUint16(4) !== 1 ||
    header.getUint32(14) > 4096 ||
    header.getUint32(18) > 4096 ||
    header.getUint16(22) !== 8 ||
    header.getUint16(24) !== 3
  )
    throw Error('Поддерживается PSD RGB, 8 бит, до 4096 × 4096 px')
  const p = readPsd(buffer, { skipThumbnail: true }),
    doc: Doc = {
      version: 1,
      name: file.name.replace(/\.psd$/i, ''),
      w: p.width,
      h: p.height,
      layers: [],
    }
  const items = p.children?.length ? p.children : [{ canvas: p.canvas, name: 'Изображение' }]
  for (const item of items) {
    const blend =
      item.blendMode && item.blendMode !== 'normal'
        ? item.blendMode.replaceAll(' ', '-')
        : 'source-over'
    if (
      item.children ||
      item.effects ||
      item.adjustment ||
      item.clipping ||
      item.vectorMask ||
      !Object.hasOwn(blends, blend)
    )
      throw Error(
        'Этот PSD содержит группы, эффекты или неподдерживаемое наложение. Сохраните копию с растровыми слоями.',
      )
    const c = item.canvas ?? surface(1, 1),
      x = item.left ?? 0,
      y = item.top ?? 0
    const l = layer('paint', item.name || 'Слой', c.width, c.height, {
      x,
      y,
      src: c.toDataURL(),
      visible: !item.hidden,
      opacity: Math.round((item.opacity ?? 1) * 100),
      blend: blend as Blend,
    })
    if (item.mask?.canvas && !item.mask.disabled) {
      const m = item.mask,
        mc = surface(l.w, l.h),
        ctx = mc.getContext('2d')!
      const v = m.defaultColor ?? 255
      ctx.fillStyle = 'rgb(' + [v, v, v].join(',') + ')'
      ctx.fillRect(0, 0, l.w, l.h)
      ctx.drawImage(m.canvas!, (m.left ?? x) - x, (m.top ?? y) - y)
      maskPixels(mc, false)
      l.mask = mc.toDataURL()
    }
    doc.layers.push(l)
  }
  return doc
}
