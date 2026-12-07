import { documentStorageKey, legacyStorageKey } from './projectFile'
import { create } from 'zustand'
import { demo, parseProject, uid, type Doc, type Layer, type Channel, type Tool } from './model'
type Entry = { doc: Doc; label: string }
type State = {
  doc: Doc
  selected: string
  tool: Tool
  channel: Channel
  maskMode: boolean
  color: string
  strength: number
  brush: number
  autoSelect: boolean
  entries: Entry[]
  index: number
  setUI: (
    p: Partial<
      Pick<
        State,
        'selected' | 'tool' | 'channel' | 'maskMode' | 'color' | 'brush' | 'strength' | 'autoSelect'
      >
    >,
  ) => void
  commit: (d: Doc, label: string, selected?: string) => void
  change: (p: Partial<Layer>, label: string) => void
  add: (l: Layer) => void
  remove: () => void
  duplicate: () => void
  reorder: (a: string, b: string) => void
  goto: (i: number) => void
  reset: (d: Doc) => void
}
function initial() {
  try {
    const raw = localStorage.getItem(documentStorageKey) ?? localStorage.getItem(legacyStorageKey)
    if (raw) return parseProject(JSON.parse(raw))
  } catch {
    /* Start a fresh session if the browser cache is unavailable. */
  }
  return demo()
}
const start = initial()
export const useEditor = create<State>((set, get) => ({
  doc: start,
  selected: start.layers.find((l) => l.kind === 'photo')?.id ?? start.layers.at(-1)!.id,
  tool: 'move',
  channel: 'RGB',
  maskMode: false,
  color: '#282c27',
  brush: 35,
  strength: 100,
  autoSelect: false,
  entries: [{ doc: start, label: 'Открытие проекта' }],
  index: 0,
  setUI: (p) => set(p),
  commit: (doc, label, selected) => {
    const s = get()
    const entries = [...s.entries.slice(0, s.index + 1), { doc, label }].slice(-35)
    const id = selected ?? s.selected
    const active = doc.layers.find((l) => l.id === id) ?? doc.layers.at(-1)!
    set({
      doc,
      entries,
      index: entries.length - 1,
      selected: active.id,
      maskMode: active.id === s.selected && !!active.mask && s.maskMode,
    })
  },
  change: (p, label) => {
    const s = get()
    const active = s.doc.layers.find((l) => l.id === s.selected)
    if (
      !active ||
      (active.locked && Object.keys(p).some((k) => !['visible', 'locked'].includes(k)))
    )
      return
    s.commit(
      { ...s.doc, layers: s.doc.layers.map((l) => (l.id === s.selected ? { ...l, ...p } : l)) },
      label,
    )
  },
  add: (l) => {
    const s = get()
    const layers = [...s.doc.layers]
    layers.splice(layers.findIndex((x) => x.id === s.selected) + 1, 0, l)
    s.commit({ ...s.doc, layers }, 'Добавление слоя', l.id)
  },
  remove: () => {
    const s = get()
    if (s.doc.layers.length === 1 || s.doc.layers.find((l) => l.id === s.selected)?.locked) return
    s.commit({ ...s.doc, layers: s.doc.layers.filter((l) => l.id !== s.selected) }, 'Удаление слоя')
  },
  duplicate: () => {
    const s = get()
    const l = s.doc.layers.find((l) => l.id === s.selected)!
    s.add({ ...l, id: uid(), locked: false, name: l.name + ' — копия' })
  },
  reorder: (a, b) => {
    const s = get()
    const layers = [...s.doc.layers]
    const from = layers.findIndex((l) => l.id === a),
      to = layers.findIndex((l) => l.id === b)
    if (from < 0 || to < 0 || from === to || layers[from].locked) return
    layers.splice(to, 0, layers.splice(from, 1)[0])
    s.commit({ ...s.doc, layers }, 'Порядок слоёв')
  },
  goto: (i) => {
    const s = get()
    if (i < 0 || i >= s.entries.length) return
    const doc = s.entries[i].doc
    set({
      doc,
      index: i,
      selected: doc.layers.find((l) => l.id === s.selected)?.id ?? doc.layers.at(-1)!.id,
      maskMode: false,
    })
  },
  reset: (doc) =>
    set({
      doc,
      entries: [{ doc, label: 'Открытие проекта' }],
      index: 0,
      selected: doc.layers.at(-1)!.id,
      maskMode: false,
      channel: 'RGB',
      tool: 'move',
    }),
}))
