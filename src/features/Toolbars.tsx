import { Keyboard, Layers3 } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '../components/UI'
import { useEditor } from '../editor/store'
import { toolset } from './tools'
export function ToolOptions() {
  const s = useEditor(),
    active = toolset.find((t) => t.id === s.tool)!,
    A = active.icon
  return (
    <div className="options">
      <span className="current-tool">
        <A size={17} />
        {active.name}
      </span>
      <i />
      {s.tool === 'move' ? (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={s.autoSelect}
              onChange={(e) => s.setUI({ autoSelect: e.target.checked })}
            />
            Автовыбор
          </label>
          <span className="context-chip">
            <Layers3 size={13} />
            Слой
          </span>
        </>
      ) : ['brush', 'eraser'].includes(s.tool) ? (
        <>
          <label className="brush-control">
            Размер{' '}
            <input
              type="range"
              min="1"
              max="320"
              value={s.brush}
              onChange={(e) => s.setUI({ brush: +e.target.value })}
            />
            {s.brush} px
          </label>
          <label className="brush-opacity">
            Нажим{' '}
            <input
              aria-label="Непрозрачность кисти"
              type="number"
              min="1"
              max="100"
              value={s.strength}
              onChange={(e) => s.setUI({ strength: Math.max(1, Math.min(100, +e.target.value)) })}
            />
            %
          </label>
        </>
      ) : (
        <span className="tool-hint">
          {
            (
              {
                select: 'Протяните рамку на холсте',
                lasso: 'Обведите область на холсте',
                crop: 'Протяните рамку кадрирования',
                text: 'Укажите положение текста',
                zoom: 'Нажмите на холст · Alt для уменьшения',
                hand: 'Перетащите холст',
                picker: 'Выберите цвет на холсте',
                gradient: 'Протяните линию градиента',
                shape: 'Протяните прямоугольник',
              } as Record<string, string>
            )[s.tool]
          }
        </span>
      )}
      {s.maskMode && (
        <button className="ctx-mode" onClick={() => s.setUI({ maskMode: false })}>
          Маска ×
        </button>
      )}
      <span className="work-label">
        <span />
        Рабочая область
      </span>
    </div>
  )
}
export function ToolRail({ shortcuts }: { shortcuts: () => void }) {
  const s = useEditor(),
    [bg, setBg] = useState('#ffffff')
  return (
    <aside className="tools">
      {toolset.map((t, i) => (
        <div key={t.id} className={[4, 8, 10].includes(i) ? 'tool-div' : ''}>
          <IconButton
            icon={t.icon}
            size={19}
            label={t.name + ' (' + t.key + ')'}
            active={s.tool === t.id}
            onClick={() => s.setUI({ tool: t.id })}
          />
        </div>
      ))}
      <div className="swatches">
        <label title="Основной цвет" style={{ background: s.color }}>
          <input
            type="color"
            aria-label="Основной цвет"
            value={s.color}
            onChange={(e) => s.setUI({ color: e.target.value })}
          />
        </label>
        <button
          title="Поменять цвета"
          style={{ background: bg }}
          onClick={() => {
            setBg(s.color)
            s.setUI({ color: bg })
          }}
        />
      </div>
      <div className="shortcut">
        <IconButton icon={Keyboard} label="Горячие клавиши" onClick={shortcuts} />
      </div>
    </aside>
  )
}
