import { ToolOptions, ToolRail } from '../features/Toolbars'
import { projectExtension, legacyProjectExtension, documentStorageKey } from '../editor/projectFile'
import { selectedPixels } from '../editor/selection'
import type { Layer } from '../editor/model'
import { LevelsDialog } from '../features/LevelsDialog'
import { useState, useRef, useEffect, useCallback } from 'react'
import { ArrowDownToLine, ChevronDown, Undo2, Redo2, Layers3, Menu } from 'lucide-react'
import { useEditor } from '../editor/store'
import { layer, parseProject, uid } from '../editor/model'
import { download, readFile, imageFor } from '../editor/render'
import { box, type Region, type Point } from '../editor/paint'
import { IconButton } from '../components/UI'
import { Sidebar } from '../features/Sidebar'
import { Stage } from '../features/Stage'
import { Dialogs, type DialogName } from '../features/Dialogs'
import { toolset } from '../features/tools'
type Item = [string, () => void, string?]
export default function App() {
  const s = useEditor(),
    l = s.doc.layers.find((x) => x.id === s.selected)!
  const [menu, setMenu] = useState(''),
    [dialog, setDialog] = useState<DialogName | 'levels' | null>(null),
    [textPos, setTextPos] = useState<Point | null>(null),
    [tab, setTab] = useState('Слои'),
    [region, setRegion] = useState<Region | null>(null),
    [grid, setGrid] = useState(true),
    [rulers, setRulers] = useState(true),
    [zoom, setZoom] = useState<number | null>(null),
    [side, setSide] = useState(false),
    [msg, setMsg] = useState(''),
    [saved, setSaved] = useState('Сохранено локально')
  const clipboard = useRef<Layer | null>(null)
  const files = useRef<HTMLInputElement>(null),
    importImage = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    menus = useRef<HTMLDivElement>(null)
  const notify = useCallback((m: string) => {
    setMsg(m)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(''), 3500)
  }, [])
  useEffect(() => {
    setSaved('Сохранение…')
    const id = setTimeout(() => {
      try {
        localStorage.setItem(documentStorageKey, JSON.stringify(s.doc))
        setSaved('Сохранено локально')
      } catch {
        setSaved('Сохраните проект в файл')
      }
    }, 450)
    return () => clearTimeout(id)
  }, [s.doc])
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!menus.current?.contains(e.target as Node)) setMenu('')
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  function file(image = false) {
    importImage.current = image
    const el = files.current!
    el.accept = image
      ? 'image/png,image/jpeg,image/webp'
      : [
          projectExtension,
          legacyProjectExtension,
          '.json',
          '.psd',
          'image/png',
          'image/jpeg',
          'image/webp',
        ].join(',')
    el.click()
  }
  async function openFile(f: File) {
    try {
      if (/\.psd$/i.test(f.name)) {
        const { importPSD } = await import('../editor/psd')
        s.reset(await importPSD(f))
        setZoom(null)
        setRegion(null)
        return
      }
      if (!/image\/(png|jpeg|webp)/.test(f.type)) {
        s.reset(parseProject(JSON.parse(await f.text())))
        setRegion(null)
        setZoom(null)
        return
      }
      const src = await readFile(f),
        im = await imageFor(src)
      const k = Math.min(
        1,
        (importImage.current ? s.doc.w : 4096) / im.width,
        (importImage.current ? s.doc.h : 4096) / im.height,
      )
      const w = Math.max(1, Math.round(im.width * k)),
        h = Math.max(1, Math.round(im.height * k))
      const name = f.name.replace(/\.[^.]+$/, '')
      const a = layer('photo', name, w, h, { src })
      if (importImage.current) s.add(a)
      else {
        s.reset({ version: 1, name, w, h, layers: [a] })
        setRegion(null)
        setZoom(null)
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Ошибка открытия файла')
    }
  }
  const save = () => {
    download(
      new Blob([JSON.stringify(s.doc)], { type: 'application/json' }),
      s.doc.name + projectExtension,
    )
    notify('Файл проекта сохранён')
  }
  const add = () => s.add(layer('paint', 'Новый слой', s.doc.w, s.doc.h))
  const editText = (p: Point | null = null) => {
    setTextPos(p)
    setDialog('text')
  }
  async function editPixels(op: 'copy' | 'cut' | 'paste' | 'clear') {
    if (op === 'paste') {
      if (clipboard.current) {
        s.add({ ...clipboard.current, id: uid() })
        setRegion(null)
      } else notify('Сначала скопируйте область слоя')
      return
    }
    if (l.locked && op !== 'copy') {
      notify('Слой заблокирован')
      return
    }
    if (s.maskMode || s.channel !== 'RGB') {
      notify('Выберите миниатюру слоя и канал RGB')
      return
    }
    try {
      if (op !== 'clear') clipboard.current = await selectedPixels(s.doc, l, region)
      if (op !== 'copy') {
        const updated = await selectedPixels(s.doc, l, region, true)
        if (useEditor.getState().doc === s.doc)
          s.commit(
            { ...s.doc, layers: s.doc.layers.map((a) => (a.id === l.id ? updated : a)) },
            'Очистка области',
          )
      }
      if (op === 'copy') notify('Фрагмент скопирован')
    } catch (err) {
      notify(String(err))
    }
  }
  const actions: Record<string, Item[]> = {
    Файл: [
      ['Новый проект', () => setDialog('new')],
      ['Открыть…', () => file(), '⌘ O'],
      ['Импортировать как слой…', () => file(true)],
      ['Переименовать проект', () => setDialog('rename')],
      ['Сохранить проект', save, '⌘ S'],
      ['Экспортировать…', () => setDialog('export')],
    ],
    Правка: [
      ['Отменить', () => s.goto(s.index - 1), '⌘ Z'],
      ['Повторить', () => s.goto(s.index + 1), '⇧ ⌘ Z'],
      ['Копировать область', () => void editPixels('copy'), '⌘ C'],
      ['Вырезать область', () => void editPixels('cut'), '⌘ X'],
      ['Вставить слоем', () => void editPixels('paste'), '⌘ V'],
      ['Очистить область', () => void editPixels('clear')],
      [
        'История действий',
        () => {
          setTab('История')
          setSide(true)
        },
      ],
    ],
    Изображение: [
      ['Уровни и цвет…', () => (l.locked ? notify('Слой заблокирован') : setDialog('levels'))],
      [
        'Кадрировать',
        () => {
          s.setUI({ tool: 'crop' })
          notify('Протяните рамку кадрирования на холсте')
        },
      ],
      [
        'Каналы',
        () => {
          setTab('Каналы')
          setSide(true)
        },
      ],
      ['Доработать в AI Studio', () => setDialog('ai')],
    ],
    Слой: [
      ['Новый слой', add],
      ['Импортировать изображение', () => file(true)],
      ['Дублировать', s.duplicate],
      [
        'Переместить выше',
        () => {
          const i = s.doc.layers.indexOf(l)
          if (i < s.doc.layers.length - 1) s.reorder(l.id, s.doc.layers[i + 1].id)
        },
      ],
      [
        'Переместить ниже',
        () => {
          const i = s.doc.layers.indexOf(l)
          if (i > 0) s.reorder(l.id, s.doc.layers[i - 1].id)
        },
      ],
      ['Удалить', s.remove],
    ],
    Выделение: [
      ['Выделить всё', () => setRegion(box({ x: 0, y: 0 }, { x: s.doc.w, y: s.doc.h })), '⌘ A'],
      ['Снять выделение', () => setRegion(null), '⌘ D'],
      ['Прямоугольная область', () => s.setUI({ tool: 'select' })],
      ['Лассо', () => s.setUI({ tool: 'lasso' })],
    ],
    Вид: [
      ['Вписать в окно', () => setZoom(null)],
      ['Масштаб 100%', () => setZoom(1)],
      [(rulers ? 'Скрыть' : 'Показать') + ' линейки', () => setRulers(!rulers)],
      [(grid ? 'Скрыть' : 'Показать') + ' сетку', () => setGrid(!grid)],
      ['Горячие клавиши', () => setDialog('keys')],
    ],
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        (e.target instanceof HTMLElement &&
          e.target.matches('input,textarea,select,[contenteditable]'))
      )
        return
      const k = e.code.replace(/^Key/, '').toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (['z', 's', 'o', 'a', 'd', 'y', 'c', 'x', 'v'].includes(k)) {
          e.preventDefault()
          if (k === 'c' || k === 'x' || k === 'v')
            void editPixels(({ c: 'copy', x: 'cut', v: 'paste' } as const)[k])
          if (k === 's') save()
          if (k === 'o') file()
          if (k === 'z') s.goto(s.index + (e.shiftKey ? 1 : -1))
          if (k === 'y') s.goto(s.index + 1)
          if (k === 'a') actions['Выделение'][0][1]()
          if (k === 'd') setRegion(null)
        }
        return
      }
      if (e.key === 'Escape') {
        setMenu('')
        setRegion(null)
        setSide(false)
      }
      if (k === 'delete') {
        if (region) void editPixels('clear')
        else s.remove()
      }
      const t = toolset.find((x) => x.key.toLowerCase() === k)
      if (t) s.setUI({ tool: t.id })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'imagestudio.svg'} alt="" />
          <b>imagestudio</b>
        </div>
        <div className="navwrap" ref={menus}>
          <button className="menu-trigger" title="Меню" onClick={() => setMenu(menu ? '' : 'Меню')}>
            <Menu size={19} />
          </button>
          <nav className="menunav">
            {Object.keys(actions).map((m) => (
              <button
                key={m}
                className={m === menu ? 'open' : ''}
                onClick={() => setMenu(menu === m ? '' : m)}
                onMouseEnter={() => {
                  if (menu) setMenu(m)
                }}
              >
                {m}
              </button>
            ))}
          </nav>
          {menu && (
            <div className="dropdown">
              {menu === 'Меню'
                ? Object.keys(actions).map((m) => (
                    <button key={m} onClick={() => setMenu(m)}>
                      {m}
                      <ChevronDown size={13} />
                    </button>
                  ))
                : actions[menu].map(([label, act, sc]) => (
                    <button
                      key={label}
                      onClick={() => {
                        setMenu('')
                        act()
                      }}
                    >
                      {label}
                      <small>{sc}</small>
                    </button>
                  ))}
            </div>
          )}
        </div>
        <div className="head-actions">
          <IconButton
            icon={Undo2}
            label="Отменить"
            disabled={!s.index}
            onClick={() => s.goto(s.index - 1)}
          />
          <IconButton
            icon={Redo2}
            label="Повторить"
            disabled={s.index === s.entries.length - 1}
            onClick={() => s.goto(s.index + 1)}
          />
          <span className="sep" />
          <button className="primary export" onClick={() => setDialog('export')}>
            <ArrowDownToLine size={16} />
            Экспорт
          </button>
        </div>
      </header>
      <ToolOptions />
      <div className={'workspace ' + (side ? 'side-open' : '')}>
        <ToolRail shortcuts={() => setDialog('keys')} />
        <Stage
          zoom={zoom}
          setZoom={setZoom}
          grid={grid}
          rulers={rulers}
          region={region}
          select={setRegion}
          textAt={editText}
          notify={notify}
          toggleSide={() => setSide(!side)}
        />
        {side && (
          <button
            className="side-scrim"
            aria-label="Закрыть боковую панель"
            onClick={() => setSide(false)}
          />
        )}
        <Sidebar
          openAI={() => setDialog('ai')}
          editText={() => editText()}
          tab={tab}
          setTab={setTab}
          notify={notify}
        />
      </div>
      <footer className="statusbar">
        <span className="save-status">
          <b />
          {saved}
        </span>
        <i />
        <span>
          {s.doc.w} × {s.doc.h} px
        </span>
        <i />
        <span>{s.channel} / 8 бит</span>
        <span className="status-end">
          <Layers3 size={12} />
          Слоёв: {s.doc.layers.length}
        </span>
      </footer>
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
      {dialog === 'levels' && <LevelsDialog close={() => setDialog(null)} />}{' '}
      {dialog && dialog !== 'levels' && (
        <Dialogs
          key={dialog}
          mode={dialog}
          close={() => {
            if (dialog === 'new') {
              setZoom(null)
              setRegion(null)
            }
            setDialog(null)
          }}
          textPos={textPos}
          notify={notify}
        />
      )}
      <input
        hidden
        type="file"
        ref={files}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void openFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
