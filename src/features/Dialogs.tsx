import { useEffect, useState } from 'react'
import { Download, Sparkles, LoaderCircle } from 'lucide-react'
import { Modal } from '../components/UI'
import { useEditor } from '../editor/store'
import { emptyDoc, layer } from '../editor/model'
import { render, download, imageFor, readFile, blobOf, surface } from '../editor/render'
import type { Point } from '../editor/paint'
import { toolset } from './tools'
const staticPreview = import.meta.env.MODE === 'pages'
export type DialogName = 'new' | 'export' | 'text' | 'ai' | 'keys' | 'rename'
type Props = {
  mode: DialogName
  close: () => void
  textPos: Point | null
  notify: (m: string) => void
}
export function Dialogs({ mode, close, textPos, notify }: Props) {
  const s = useEditor(),
    l = s.doc.layers.find((x) => x.id === s.selected)!,
    edit = mode === 'text' && !textPos && l.kind === 'text'
  const [name, setName] = useState(mode === 'new' ? 'Новый проект' : s.doc.name),
    [w, setW] = useState(s.doc.w),
    [h, setH] = useState(s.doc.h),
    [format, setFormat] = useState('png'),
    [text, setText] = useState(edit ? (l.text ?? '') : ''),
    [size, setSize] = useState(edit ? (l.size ?? 100) : 120),
    [color, setColor] = useState(edit ? (l.color ?? s.color) : s.color),
    [italic, setItalic] = useState(edit ? !!l.italic : true),
    [prompt, setPrompt] = useState(''),
    [token, setToken] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [ready, setReady] = useState<boolean | null>(staticPreview ? false : null),
    [auth, setAuth] = useState(false),
    [preview, setPreview] = useState('')
  useEffect(() => {
    let live = true
    if (mode === 'ai' && !staticPreview)
      fetch('/api/status')
        .then((r) => r.json())
        .then((x) => {
          if (live) {
            setReady(x.configured)
            setAuth(x.auth)
          }
        })
        .catch(() => {
          if (live) setReady(false)
        })
    if (mode === 'ai' || mode === 'export')
      render(s.doc)
        .then((c) => {
          if (live) {
            const small = surface(640, Math.max(1, Math.round((c.height * 640) / c.width)))
            small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height)
            setPreview(small.toDataURL())
          }
        })
        .catch((e) => {
          if (live) setError(e.message)
        })
    return () => {
      live = false
    }
  }, [mode, s.doc])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'new') s.reset(emptyDoc(name.trim() || 'Новый проект', w, h))
      if (mode === 'rename')
        s.commit({ ...s.doc, name: name.trim() || s.doc.name }, 'Название проекта')
      if (mode === 'text') {
        const props = {
          text,
          size,
          color,
          italic,
          name: text.split('\n')[0].slice(0, 45),
          w: Math.min(
            8192,
            Math.max(
              50,
              Math.ceil(Math.max(...text.split('\n').map((line) => line.length)) * size * 0.8),
            ),
          ),
          h: Math.min(8192, Math.ceil(text.split('\n').length * size * 1.2)),
        }
        if (edit) s.change(props, 'Редактирование текста')
        else
          s.add(
            layer('text', props.name, props.w, props.h, {
              ...props,
              x: textPos?.x ?? 50,
              y: textPos?.y ?? 50,
            }),
          )
        s.setUI({ tool: 'move' })
      }
      if (mode === 'export' && format === 'psd') {
        const { exportPSD } = await import('../editor/psd')
        download(await exportPSD(s.doc), name + '.psd')
        notify('PSD со слоями экспортирован')
      }
      if (mode === 'export' && format !== 'psd') {
        const c = await render(s.doc)
        if (format === 'jpeg') {
          const ctx = c.getContext('2d')!
          ctx.globalCompositeOperation = 'destination-over'
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, c.width, c.height)
        }
        download(
          await blobOf(c, 'image/' + format),
          name + '.' + (format === 'jpeg' ? 'jpg' : format),
        )
        notify('Изображение экспортировано')
      }
      if (mode === 'ai') {
        if (staticPreview || !ready) throw Error('AI-провайдер отключён')
        const data = new FormData()
        data.append('image', await blobOf(await render(s.doc)), 'input.png')
        data.append('prompt', prompt)
        const r = await fetch('/api/edit', {
          method: 'POST',
          headers: token ? { Authorization: 'Bearer ' + token } : {},
          body: data,
        })
        if (!r.ok) throw Error((await r.json()).error || 'Ошибка сервиса')
        const blob = await r.blob(),
          src = await readFile(new File([blob], 'edit.png', { type: blob.type }))
        await imageFor(src)
        const result = layer('photo', 'AI · ' + prompt.slice(0, 35), s.doc.w, s.doc.h, { src })
        s.commit({ ...s.doc, layers: [...s.doc.layers, result] }, 'AI-доработка', result.id)
        notify('Результат добавлен верхним слоем')
      }
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const title = {
    new: 'Новый проект',
    export: 'Экспорт изображения',
    text: edit ? 'Редактирование текста' : 'Новый текст',
    ai: 'AI Studio',
    keys: 'Горячие клавиши',
    rename: 'Название проекта',
  }[mode]
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close()
      }}
    >
      {mode === 'keys' ? (
        <div className="keylist">
          {toolset.map((t) => (
            <div key={t.id}>
              {t.name}
              <kbd>{t.key}</kbd>
            </div>
          ))}
          <div>
            Отменить<kbd>Ctrl / ⌘ Z</kbd>
          </div>
          <div>
            Сохранить проект<kbd>Ctrl / ⌘ S</kbd>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          {(mode === 'export' || mode === 'ai') && preview && (
            <img className="preview" src={preview} alt="Предпросмотр композиции" />
          )}
          {['export', 'new', 'rename'].includes(mode) && (
            <label>
              Название
              <input
                autoFocus
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          {mode === 'new' && (
            <>
              <div className="form-pair">
                <label>
                  Ширина, px
                  <input
                    type="number"
                    min="1"
                    max="4096"
                    required
                    value={w || ''}
                    onChange={(e) => setW(+e.target.value)}
                  />
                </label>
                <label>
                  Высота, px
                  <input
                    type="number"
                    min="1"
                    max="4096"
                    required
                    value={h || ''}
                    onChange={(e) => setH(+e.target.value)}
                  />
                </label>
              </div>
              <small>Текущий проект можно сохранить через меню «Файл».</small>
            </>
          )}
          {mode === 'export' && (
            <label>
              Формат
              <select value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="png">PNG · с прозрачностью</option>
                <option value="jpeg">JPEG · белый фон</option>
                <option value="webp">WebP</option>
                <option value="psd">PSD · растровые слои и маски</option>
              </select>
            </label>
          )}
          {mode === 'text' && (
            <>
              <label>
                Текст
                <textarea
                  autoFocus
                  required
                  maxLength={3000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="form-pair">
                <label>
                  Размер, px
                  <input
                    type="number"
                    min="1"
                    max="2048"
                    required
                    value={size || ''}
                    onChange={(e) => setSize(+e.target.value)}
                  />
                </label>
                <label>
                  Цвет
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                </label>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={italic}
                  onChange={(e) => setItalic(e.target.checked)}
                />
                Курсив
              </label>
            </>
          )}
          {mode === 'ai' && (
            <>
              <label>
                Как доработать изображение?
                <textarea
                  required
                  maxLength={4000}
                  placeholder="Например, добавить лёгкий туман в долине"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
              {auth && (
                <label>
                  Ключ доступа к студии
                  <input
                    type="password"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </label>
              )}
              <small>
                {ready === false
                  ? staticPreview
                    ? 'В демоверсии AI отключён. Изображение остаётся в браузере.'
                    : 'Для подключения задайте AI_API_KEY на сервере. Настройки провайдера описаны в README.'
                  : ready === null
                    ? 'Проверка подключения…'
                    : 'Композиция будет отправлена провайдеру. Результат появится на новом слое.'}
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <footer>
            <button type="button" className="plain-btn" disabled={busy} onClick={close}>
              Отмена
            </button>
            <button className="primary" disabled={busy || (mode === 'ai' && !ready)}>
              {busy ? (
                <LoaderCircle size={16} className="spin" />
              ) : mode === 'export' ? (
                <Download size={16} />
              ) : mode === 'ai' ? (
                <Sparkles size={16} />
              ) : null}
              {busy
                ? 'Обработка…'
                : {
                    export: 'Экспортировать',
                    new: 'Создать',
                    rename: 'Сохранить',
                    text: 'Применить',
                    ai: 'Доработать',
                    keys: '',
                  }[mode]}
            </button>
          </footer>
        </form>
      )}
    </Modal>
  )
}
