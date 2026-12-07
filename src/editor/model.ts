import { alpineAsset } from './projectFile'
import { validLevels, type Levels } from './adjustments'
export const blends = {
  'source-over': 'Обычный',
  multiply: 'Умножение',
  screen: 'Экран',
  overlay: 'Перекрытие',
  darken: 'Затемнение',
  lighten: 'Осветление',
  'color-dodge': 'Осветление основы',
  'color-burn': 'Затемнение основы',
  'hard-light': 'Жёсткий свет',
  'soft-light': 'Мягкий свет',
  difference: 'Разница',
  exclusion: 'Исключение',
  hue: 'Цветовой тон',
  saturation: 'Насыщенность',
  color: 'Цветность',
  luminosity: 'Яркость',
} as const
export type Blend = keyof typeof blends
export type Kind = 'photo' | 'paint' | 'text' | 'fill' | 'mark'
export type Channel = 'RGB' | 'R' | 'G' | 'B' | 'A'
export type Tool =
  | 'move'
  | 'select'
  | 'lasso'
  | 'crop'
  | 'picker'
  | 'brush'
  | 'eraser'
  | 'gradient'
  | 'text'
  | 'shape'
  | 'hand'
  | 'zoom'
export type Layer = {
  id: string
  name: string
  kind: Kind
  visible: boolean
  locked: boolean
  x: number
  y: number
  w: number
  h: number
  opacity: number
  blend: Blend
  src?: string
  mask?: string
  color?: string
  text?: string
  size?: number
  italic?: boolean
  levels?: Levels
}
export type Doc = { version: 1; name: string; w: number; h: number; layers: Layer[] }
export const uid = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
export function layer(
  kind: Kind,
  name: string,
  w: number,
  h: number,
  props: Partial<Layer> = {},
): Layer {
  return {
    id: uid(),
    kind,
    name,
    w,
    h,
    x: 0,
    y: 0,
    visible: true,
    locked: false,
    opacity: 100,
    blend: 'source-over',
    ...props,
  }
}
export function emptyDoc(name: string, w: number, h: number): Doc {
  return { version: 1, name, w, h, layers: [layer('paint', 'Слой 1', w, h)] }
}
export function demo(): Doc {
  const w = 1600,
    h = 1200
  return {
    version: 1,
    name: 'Альпийские этюды',
    w,
    h,
    layers: [
      layer('fill', 'Фон', w, h, { color: '#f0dfcf', locked: true }),
      layer('photo', 'Горный пейзаж', w, h, { src: alpineAsset }),
      layer('fill', 'Тёплый свет', w, h, { color: '#ffc595', opacity: 12, blend: 'soft-light' }),
      layer('text', 'Alpine Studies', 1450, 245, {
        x: 83,
        y: 824,
        text: 'Alpine Studies',
        color: '#fff8e9',
        size: 188,
        italic: true,
      }),
      layer('mark', 'Полевые заметки', w, h),
    ],
  }
}
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object'
}
const dim = (n: unknown, max = 4096) =>
  typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= max
const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100000
const source = (s: unknown) =>
  s === undefined ||
  s === alpineAsset ||
  (typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s))
export function parseProject(payload: unknown): Doc {
  if (
    !object(payload) ||
    payload.version !== 1 ||
    typeof payload.name !== 'string' ||
    !dim(payload.w) ||
    !dim(payload.h) ||
    !Array.isArray(payload.layers) ||
    !payload.layers.length ||
    payload.layers.length > 256
  )
    throw Error('Некорректный формат проекта')
  const ids = new Set()
  for (const l of payload.layers) {
    if (
      !object(l) ||
      typeof l.id !== 'string' ||
      ids.has(l.id) ||
      typeof l.name !== 'string' ||
      !['photo', 'paint', 'text', 'fill', 'mark'].includes(String(l.kind)) ||
      !finite(l.x) ||
      !finite(l.y) ||
      !dim(l.w, 8192) ||
      !dim(l.h, 8192) ||
      typeof l.opacity !== 'number' ||
      !Number.isFinite(l.opacity) ||
      l.opacity < 0 ||
      l.opacity > 100 ||
      typeof l.blend !== 'string' ||
      !Object.hasOwn(blends, l.blend) ||
      typeof l.visible !== 'boolean' ||
      typeof l.locked !== 'boolean' ||
      (l.levels !== undefined && !validLevels(l.levels)) ||
      !source(l.src) ||
      !source(l.mask) ||
      (l.text !== undefined && typeof l.text !== 'string') ||
      (l.size !== undefined && !dim(l.size, 4096)) ||
      (l.color !== undefined && (typeof l.color !== 'string' || !/^#[a-f\d]{6}$/i.test(l.color)))
    )
      throw Error('Повреждены данные слоя')
    ids.add(l.id)
  }
  return payload as unknown as Doc
}
