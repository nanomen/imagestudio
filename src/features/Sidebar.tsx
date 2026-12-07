import {imageUrl} from '../editor/projectFile'
import { useState } from 'react'
import {
  Layers3,
  SlidersHorizontal,
  History,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Copy,
  SquareDashed,
  Type,
  LockKeyhole,
  UnlockKeyhole,
  ScanLine,
  Sparkles,
  ArrowUpRight,
  Image as ImageIcon,
} from 'lucide-react'
import { useEditor } from '../editor/store'
import { blends, layer, type Blend, type Layer, type Channel } from '../editor/model'
import { surface } from '../editor/render'
import { IconButton } from '../components/UI'
export function Thumb({ l }: { l: Layer }) {
  return (
    <span
      className={'thumb thumb-' + l.kind}
      style={
        l.src
          ? { backgroundImage: 'url("' + imageUrl(l.src) + '")' }
          : l.kind === 'fill'
            ? { backgroundColor: l.color }
            : {}
      }
    >
      {l.kind === 'text' ? <Type size={18} /> : l.kind === 'mark' ? <ScanLine size={17} /> : null}
    </span>
  )
}
export function Sidebar({
  openAI,
  editText,
  notify,
  tab,
  setTab,
}: {
  openAI: () => void
  editText: () => void
  notify: (s: string) => void
  tab: string
  setTab: (s: string) => void
}) {
  const s = useEditor(),
    l = s.doc.layers.find((x) => x.id === s.selected)!
  const [fold, setFold] = useState(false)
  const select = (x: Layer) => s.setUI({ selected: x.id, maskMode: false })
  function mask() {
    if (l.locked) return
    if (!l.mask) {
      const c = surface(l.w, l.h),
        ctx = c.getContext('2d')!
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, l.w, l.h)
      s.change({ mask: c.toDataURL() }, 'Добавление маски')
    }
    s.setUI({ maskMode: true, tool: 'eraser' })
    notify('Ластик скрывает участки маски, кисть восстанавливает')
  }
  return (
    <aside className="inspector">
      <div className="panel-tabs">
        {['Слои', 'Каналы', 'История'].map((v, i) => {
          const I = [Layers3, SlidersHorizontal, History][i]
          return (
            <button key={v} className={tab === v ? 'chosen' : ''} onClick={() => setTab(v)}>
              <I size={14} />
              {v}
            </button>
          )
        })}
      </div>
      {tab === 'Слои' ? (
        <>
          <div className="blend-controls">
            <select
              aria-label="Режим наложения"
              value={l.blend}
              disabled={l.locked}
              onChange={(e) => s.change({ blend: e.target.value as Blend }, 'Режим наложения')}
            >
              {Object.entries(blends).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
            <label className="opacity" title="Непрозрачность">
              <input
                aria-label="Непрозрачность"
                type="number"
                min="0"
                max="100"
                value={l.opacity}
                disabled={l.locked}
                onChange={(e) =>
                  s.change(
                    { opacity: Math.max(0, Math.min(100, +e.target.value)) },
                    'Непрозрачность',
                  )
                }
              />
              %
            </label>
          </div>
          <div className="layerlist">
            {[...s.doc.layers].reverse().map((x) => (
              <div
                key={x.id}
                className={
                  'layer-row ' +
                  (x.id === l.id ? 'selected ' : '') +
                  (!x.visible ? 'invisible' : '')
                }
                draggable={!x.locked}
                onDragStart={(e) => e.dataTransfer.setData('text/layer', x.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => s.reorder(e.dataTransfer.getData('text/layer'), x.id)}
              >
                <button
                  className="layer-target"
                  onClick={() => select(x)}
                  onDoubleClick={() => {
                    select(x)
                    if (x.kind === 'text') editText()
                  }}
                >
                  <Thumb l={x} />
                  <span>{x.name}</span>
                </button>
                {x.mask && (
                  <button
                    className={'mask-thumb ' + (s.maskMode && s.selected === x.id ? 'editing' : '')}
                    title="Редактировать маску"
                    onClick={() => {
                      select(x)
                      s.setUI({ maskMode: true, tool: 'eraser' })
                    }}
                    style={{ backgroundImage: 'url(' + imageUrl(x.mask) + ')' }}
                  />
                )}
                {x.locked && <LockKeyhole size={12} />}
                <IconButton
                  icon={x.visible ? Eye : EyeOff}
                  label={(x.visible ? 'Скрыть ' : 'Показать ') + x.name}
                  size={14}
                  onClick={() =>
                    s.commit(
                      {
                        ...s.doc,
                        layers: s.doc.layers.map((a) =>
                          a.id === x.id ? { ...a, visible: !a.visible } : a,
                        ),
                      },
                      'Видимость слоя',
                    )
                  }
                />
              </div>
            ))}
          </div>
          <div className="layer-actions">
            <IconButton
              icon={Plus}
              label="Добавить слой"
              onClick={() => s.add(layer('paint', 'Новый слой', s.doc.w, s.doc.h))}
            />
            <IconButton
              icon={SquareDashed}
              label="Добавить или редактировать маску"
              onClick={mask}
              disabled={l.locked}
            />
            <IconButton icon={Copy} label="Дублировать слой" onClick={s.duplicate} />
            <IconButton
              icon={l.locked ? LockKeyhole : UnlockKeyhole}
              label="Блокировка слоя"
              onClick={() => s.change({ locked: !l.locked }, 'Блокировка')}
            />
            <IconButton
              icon={Trash2}
              label="Удалить слой"
              disabled={l.locked || s.doc.layers.length === 1}
              onClick={s.remove}
            />
          </div>
        </>
      ) : tab === 'Каналы' ? (
        <div className="channel-list">
          {(['RGB', 'R', 'G', 'B', 'A'] as Channel[]).map((ch, i) => (
            <button
              key={ch}
              className={s.channel === ch ? 'selected' : ''}
              onClick={() => s.setUI({ channel: ch })}
            >
              <span className={'channel-dot chan-' + ch} />
              {['RGB', 'Красный', 'Зелёный', 'Синий', 'Альфа'][i]}
              <span>{ch}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="history">
          {s.entries.map((e, i) => (
            <button key={i} className={i === s.index ? 'selected' : ''} onClick={() => s.goto(i)}>
              <History size={14} />
              {e.label}
              <small>{i + 1}</small>
            </button>
          ))}
        </div>
      )}
      <div className="properties">
        <button className="section-head" onClick={() => setFold(!fold)}>
          <SlidersHorizontal size={15} />
          Свойства
          <ChevronDown size={14} style={{ transform: fold ? 'rotate(-90deg)' : '' }} />
        </button>
        {!fold && (
          <>
            <div className="eyebrow">ТРАНСФОРМАЦИЯ</div>
            <div className="propgrid">
              {(['x', 'y', 'w', 'h'] as const).map((key, i) => (
                <label key={l.id + key}>
                  <span>{['X', 'Y', 'Ш', 'В'][i]}</span>
                  <input
                    key={l[key]}
                    aria-label={['Координата X', 'Координата Y', 'Ширина слоя', 'Высота слоя'][i]}
                    type="number"
                    defaultValue={l[key]}
                    disabled={l.locked}
                    onBlur={(e) => {
                      const v = Number(e.target.value)
                      if (
                        Number.isInteger(v) &&
                        Math.abs(v) <= 8192 &&
                        (i < 2 || v > 0) &&
                        v !== l[key]
                      )
                        s.change({ [key]: v }, 'Трансформация')
                      else e.target.value = String(l[key])
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                  <small>px</small>
                </label>
              ))}
            </div>
            <div className="layer-meta">
              <ImageIcon size={13} />
              {
                {
                  photo: 'Растровый слой',
                  paint: 'Растровый слой',
                  text: 'Текстовый слой',
                  fill: 'Цветовая заливка',
                  mark: 'Графический слой',
                }[l.kind]
              }
            </div>
            <label className="name-field">
              Имя слоя
              <input
                key={l.id + l.name}
                defaultValue={l.name}
                disabled={l.locked}
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value !== l.name)
                    s.change({ name: e.target.value.trim() }, 'Имя слоя')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
            {l.kind === 'text' && (
              <button className="plain-btn" onClick={editText}>
                Изменить текст
              </button>
            )}
            {l.kind === 'fill' && (
              <label className="name-field">
                Цвет
                <input
                  aria-label="Цвет заливки"
                  type="color"
                  value={l.color}
                  disabled={l.locked}
                  onChange={(e) => s.change({ color: e.target.value }, 'Цвет заливки')}
                />
              </label>
            )}
            {l.mask && (
              <button
                className="plain-btn"
                disabled={l.locked}
                onClick={() => s.change({ mask: undefined }, 'Удаление маски')}
              >
                Удалить маску
              </button>
            )}
          </>
        )}
      </div>
      <button className="ai-card" onClick={openAI}>
        <span className="ai-orbit">
          <Sparkles size={23} />
        </span>
        <span>
          <strong>AI Studio</strong>
          <small>Доработка изображения</small>
        </span>
        <ArrowUpRight size={18} />
      </button>
    </aside>
  )
}
