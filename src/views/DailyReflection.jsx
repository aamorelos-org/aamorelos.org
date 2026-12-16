import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/layout/Breadcrumb'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { api } from '../services/api'
import styles from './Reflections.module.css'
import dailyStyles from './DailyReflection.module.css'
import { parseBookAnnotation } from '../utils/annotation'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkBreaks from 'remark-breaks'
import rehypeRaw from 'rehype-raw'

function todayMMDD() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${month}-${day}`
}

function parseFechaParam(value) {
  const match = /^(\d{2})-(\d{2})$/.exec(String(value || '').trim())
  if (!match) {
    return null
  }
  const month = Number(match[1])
  const day = Number(match[2])
  const daysInMonth = new Date(2024, month, 0).getDate()
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) {
    return null
  }
  return `${match[1]}-${match[2]}`
}

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

const WEEKDAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

function formatMMDD(year, month, day) {
  return `${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatFechaHumana(mmdd) {
  const match = /^(\d{2})-(\d{2})$/.exec(String(mmdd || ''))
  if (!match) {
    return mmdd || ''
  }
  const month = Number(match[1])
  const day = Number(match[2])
  const year = new Date().getFullYear()
  const daysInMonth = new Date(year, month, 0).getDate()
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) {
    return mmdd
  }
  return `${day} de ${MONTHS[month - 1]}`
}

function splitIntoBlocks(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
}

const MD_BASE =
  import.meta.env?.VITE_MD_BASE || 'https://images.aamorelos.org/libros_anotados'

function buildMdUrl(libro, file) {
  let base = MD_BASE
  while (base.endsWith('/')) {
    base = base.slice(0, -1)
  }
  return `${base}/${encodeURIComponent(libro)}/${encodeURIComponent(file)}`
}

function splitMdFiles(md) {
  return String(md || '')
    .split(';')
    .map((file) => file.trim())
    .filter(Boolean)
}

function normaliseFecha(value) {
  if (!value) {
    return ''
  }
  const str = String(value).trim()
  let match = /^(\d{2})-(\d{2})$/.exec(str)
  if (match) {
    return `${match[1]}-${match[2]}`
  }
  match = /^\d{4}-(\d{2})-(\d{2})/.exec(str)
  if (match) {
    return `${match[1]}-${match[2]}`
  }
  match = /^(\d{2})\/(\d{2})\/\d{4}/.exec(str)
  if (match) {
    return `${match[2]}-${match[1]}`
  }
  return str
}

const RE_ENCABEZADO = /^[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]{2,60}\s*\d+$/

function dividirEnParrafos(lineas) {
  const parrafos = []
  let actual = null
  const cerrar = () => {
    if (actual && actual.lineas.length > 0) parrafos.push(actual)
    actual = null
  }

  for (const { index, text } of lineas) {
    const trimmed = text.trim()
    const conMarca = /^\s{2,}\S/.test(text)

    if (!trimmed) {
      cerrar()
      continue
    }

    if (!actual && RE_ENCABEZADO.test(trimmed)) {
      actual = { tipo: 'encabezado', lineas: [{ index, text }] }
      continue
    }

    if (actual?.tipo === 'encabezado' && conMarca) {
      cerrar()
      actual = { tipo: 'parrafo', lineas: [{ index, text }] }
      continue
    }

    if (actual?.tipo === 'encabezado') {
      cerrar()
      actual = { tipo: 'parrafo', lineas: [{ index, text }] }
      continue
    }

    if (conMarca && actual?.lineas.length > 0) {
      cerrar()
      actual = { tipo: 'parrafo', lineas: [{ index, text }] }
      continue
    }

    if (!actual) {
      actual = { tipo: 'parrafo', lineas: [{ index, text }] }
      continue
    }

    actual.lineas.push({ index, text })
  }
  cerrar()
  return parrafos
}

function DocumentacionAnotada({ raw, fecha }) {
  let parsed
  let lineasHit = new Set()
  try {
    parsed = parseBookAnnotation(raw)
    const entries = fecha && parsed.matches[fecha] ? [parsed.matches[fecha]] : []
    lineasHit = new Set(entries.flat())
  } catch {
    return <pre className={dailyStyles.mdFallback}>{String(raw || '')}</pre>
  }

  const parrafos = dividirEnParrafos(parsed.visible)
  const bloques = parrafos.map((p) => {
    if (p.tipo === 'encabezado') return '## ' + p.lineas.map((l) => l.text.trim()).join(' ')

    const texto = p.lineas
      .map(({ index, text }) =>
        lineasHit.has(index)
          ? `<mark class="mdQuote">${escaparHtml(text.trim().replace(/\s+/g, ' '))}</mark>`
          : escaparHtml(text.trim().replace(/\s+/g, ' ')),
      )
      .join(' ')
    return texto
  })

  const markdown = bloques.join('\n\n')

  return (
    <article className={dailyStyles.mdReader}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeRaw]}
        components={{
          h2: ({ children, ...props }) => <div className={dailyStyles.mdEncabezado} {...props}>{children}</div>,
          mark: ({ children }) => <mark className={dailyStyles.mdQuote}>{children}</mark>,
        }}
      >
        {markdown}
      </ReactMarkdown>
    </article>
  )
}

function escaparHtml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Reflexión diaria con la fuente del texto anotada.
 */
export function DailyReflection() {
  useDocumentTitle('Reflexión del día')

  const [searchParams, setSearchParams] = useSearchParams()
  const fechaParam = parseFechaParam(searchParams.get('fecha'))
  const [fecha, setFecha] = useState(() => fechaParam || todayMMDD())
  const [viewDate, setViewDate] = useState(() => {
    const base = parseFechaParam(searchParams.get('fecha')) || todayMMDD()
    const [month, day] = base.split('-').map(Number)
    const now = new Date()
    return new Date(now.getFullYear(), month - 1, day)
  })
  const [reflexion, setReflexion] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retryTick, setRetryTick] = useState(0)
  const [viewer, setViewer] = useState({ open: false, loading: false, docs: [] })
  const [shareStatus, setShareStatus] = useState('')
  const closeButtonRef = useRef(null)
  const citaButtonRef = useRef(null)
  const modalBodyRef = useRef(null)

  const viewYear = viewDate.getFullYear()
  const viewMonth = viewDate.getMonth()

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    return [
      ...Array.from({ length: firstDay }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ]
  }, [viewYear, viewMonth])

  const todayStr = todayMMDD()

  const updateFecha = (nextFecha, nextViewDate) => {
    setFecha(nextFecha)
    if (nextViewDate) {
      setViewDate(nextViewDate)
    }
    setShareStatus('')
    setSearchParams({ fecha: nextFecha }, { replace: true })
  }

  useEffect(() => {
    let active = true
    setLoading(true)

    api
      .getReflexionDiaria(fecha)
      .then((response) => {
        if (active) {
          const list = Array.isArray(response?.data) ? response.data : (Array.isArray(response) ? response : [])
          setReflexion(list[0] || null)
          setLoadError('')
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setReflexion(null)
          setLoadError('No se pudo cargar la reflexión del día. Intenta recargar la página.')
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [fecha, retryTick])

  const handlePickDay = (day) => {
    updateFecha(formatMMDD(viewYear, viewMonth, day))
  }

  const moveMonth = (direction) => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + direction, 1))
  }

  const goToday = () => {
    const now = new Date()
    updateFecha(
      `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      new Date(now.getFullYear(), now.getMonth(), 1),
    )
  }

  const changeDay = (offset) => {
    const next = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1)
    const [month, day] = fecha.split('-').map(Number)
    next.setMonth(month - 1, day + offset)
    updateFecha(
      formatMMDD(next.getFullYear(), next.getMonth(), next.getDate()),
      new Date(next.getFullYear(), next.getMonth(), 1),
    )
  }

  const retryLoad = () => {
    setRetryTick((tick) => tick + 1)
  }

  const closeModal = () => {
    setViewer((prev) => ({ ...prev, open: false }))
    citaButtonRef.current?.focus()
  }

  const openModal = () => {
    const files = splitMdFiles(reflexion?.md)
    const libro = reflexion?.libro

    if (!libro || files.length === 0) {
      return
    }

    setViewer({ open: true, loading: true, docs: [] })

    Promise.allSettled(
      files.map(async (file) => {
        const url = buildMdUrl(libro, file)
        const response = await fetch(url)

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        return { file, url, content: await response.text() }
      }),
    ).then((results) => {
      setViewer((prev) => {
        if (!prev.open) {
          return prev
        }

        const docs = results.map((result, index) => {
          const file = files[index]
          const url = buildMdUrl(libro, file)

          if (result.status === 'fulfilled') {
            return { ...result.value, ok: true }
          }

          const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
          return { file, url, ok: false, error: reason }
        })

        return { open: true, loading: false, docs }
      })
    }).catch(() => {
      setViewer((prev) => (
        prev.open ? { open: false, loading: false, docs: [] } : prev
      ))
    })
  }

  useEffect(() => {
    if (!viewer.open) {
      return undefined
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setViewer((prev) => ({ ...prev, open: false }))
        citaButtonRef.current?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [viewer.open])

  useEffect(() => {
    if (!viewer.open || viewer.loading) {
      return undefined
    }

    const frame = requestAnimationFrame(() => {
      const body = modalBodyRef.current
      if (!body) {
        return
      }

      const mark = body.querySelector('mark.mdQuote')
      if (!mark) {
        body.scrollTop = 0
        return
      }

      const top = mark.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      body.scrollTo({
        top: Math.max(0, top - body.clientHeight * 0.3),
        behavior: reduceMotion ? 'auto' : 'smooth',
      })
    })

    return () => cancelAnimationFrame(frame)
  }, [viewer.open, viewer.loading, viewer.docs])

  const textoBlocks = splitIntoBlocks(reflexion?.texto)
  const contenidoBlocks = splitIntoBlocks(reflexion?.contenido)
  const mdFiles = splitMdFiles(reflexion?.md)
  const canViewSource = Boolean(reflexion?.libro) && mdFiles.length > 0
  const shareUrl = `${window.location.origin}/reflexiones-diarias?fecha=${encodeURIComponent(fecha)}`

  const buildShareText = () => {
    const lines = [String(reflexion?.titulo || '').toUpperCase()]
    lines.push('', formatFechaHumana(reflexion?.fecha || fecha))

    if (reflexion?.cita) {
      lines.push('', reflexion.cita)
    }
    if (textoBlocks.length > 0) {
      lines.push('', ...textoBlocks)
    }
    if (contenidoBlocks.length > 0) {
      lines.push('', ...contenidoBlocks)
    }

    lines.push('', shareUrl)
    return lines.join('\n').trim()
  }

  const shareReflection = async () => {
    if (!reflexion) {
      return
    }

    const text = buildShareText()
    const title = `Reflexión diaria - ${reflexion.titulo || formatFechaHumana(fecha)}`

    try {
      if (navigator.share) {
        await navigator.share({ title, text })
        setShareStatus('Reflexión compartida.')
        return
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setShareStatus('Texto copiado para compartir.')
        return
      }

      window.prompt('Copia el texto para compartir:', text)
    } catch (error) {
      if (error?.name === 'AbortError') {
        return
      }
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          setShareStatus('Texto copiado para compartir.')
          return
        } catch {
          // sin fallback adicional
        }
      }
      setShareStatus('No se pudo compartir. Intenta de nuevo.')
    }
  }

  return (
    <div>
      <Breadcrumb items={[{ label: 'Inicio', to: '/' }, { label: 'Reflexiones', to: '/reflexiones' }, { label: 'Reflexión del día' }]} />

      <div className={styles.warmPage}>
        <div className={dailyStyles.dailyModule}>
          <div className={styles.detailBody} aria-live="polite">
            {loading ? (
              <p className={dailyStyles.empty}>Cargando reflexión del día...</p>
            ) : loadError ? (
              <div className={dailyStyles.empty}>
                <p>{loadError}</p>
                <p>
                  <button type="button" className={dailyStyles.actionBtn} onClick={retryLoad}>
                    Reintentar
                  </button>
                </p>
              </div>
            ) : !reflexion ? (
              <div className={dailyStyles.empty}>
                <p>No hay reflexión diaria para el {formatFechaHumana(fecha)}.</p>
                <p>
                  <Link to="/reflexiones">Ver todas las reflexiones</Link>
                </p>
              </div>
            ) : (
              <>
                <h2 className={styles.detailTitle}>{String(reflexion.titulo || '').toUpperCase()}</h2>
                <p className={dailyStyles.dailyDate}>{formatFechaHumana(reflexion.fecha || fecha)}</p>
                <div className={dailyStyles.dayNav}>
                  <button type="button" className={dailyStyles.dayBtn} onClick={() => changeDay(-1)} aria-label="Día anterior">
                    ← Anterior
                  </button>
                  <button type="button" className={dailyStyles.dayBtn} onClick={goToday} aria-label="Ir a hoy">
                    Hoy
                  </button>
                  <button type="button" className={dailyStyles.dayBtn} onClick={() => changeDay(1)} aria-label="Día siguiente">
                    Siguiente →
                  </button>
                  <button type="button" className={dailyStyles.actionBtn} onClick={shareReflection} aria-label="Compartir reflexión diaria">
                    Compartir
                  </button>
                </div>
                {shareStatus ? <p className={dailyStyles.shareStatus} role="status" aria-live="polite">{shareStatus}</p> : null}

                {reflexion.cita ? (
                  canViewSource ? (
                    <button
                      type="button"
                      ref={citaButtonRef}
                      className={`${styles.quoteBox} ${dailyStyles.citaButton}`}
                      onClick={openModal}
                      aria-haspopup="dialog"
                      title="Ver página del libro"
                    >
                      <span className={dailyStyles.citaQuote}>{reflexion.cita}</span>
                      <span className={dailyStyles.citaHint}>Ver {mdFiles.length > 1 ? `las ${mdFiles.length} páginas` : 'la página'} del libro ↗</span>
                    </button>
                  ) : (
                    <blockquote className={styles.quoteBox}>{reflexion.cita}</blockquote>
                  )
                ) : null}

                {textoBlocks.length > 0 ? (
                  <div className={styles.articleBody}>
                    {textoBlocks.map((block, index) => (
                      <p key={index}>{block}</p>
                    ))}
                  </div>
                ) : null}

                {contenidoBlocks.length > 0 ? (
                  <div className={styles.articleBody}>
                    {contenidoBlocks.map((block, index) => (
                      <p key={index}>{block}</p>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>

          <aside className={dailyStyles.dateCard}>
            <div className={dailyStyles.calendar} aria-label="Calendario de reflexiones">
              <div className={dailyStyles.calHeader}>
                <button type="button" className={dailyStyles.calNav} onClick={() => moveMonth(-1)} aria-label="Mes anterior">
                  ←
                </button>
                <span>{MONTHS[viewMonth]} {viewYear}</span>
                <button type="button" className={dailyStyles.calNav} onClick={() => moveMonth(1)} aria-label="Mes siguiente">
                  →
                </button>
              </div>
              <div className={dailyStyles.calActions}>
                <button type="button" className={dailyStyles.actionBtn} onClick={goToday}>
                  Hoy
                </button>
              </div>
              <div className={dailyStyles.calGrid}>
                {WEEKDAYS.map((day, index) => (
                  <span key={index} className={dailyStyles.calWeekday}>{day}</span>
                ))}
                {cells.map((day, index) => {
                  if (day === null) {
                    return <span key={`blank-${index}`} className={dailyStyles.calBlank} />
                  }
                  const value = formatMMDD(viewYear, viewMonth, day)
                  const isSelected = value === fecha
                  const isToday = value === todayStr
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`${dailyStyles.calDay} ${isSelected ? dailyStyles.calSelected : ''} ${isToday ? dailyStyles.calToday : ''}`}
                      onClick={() => handlePickDay(day)}
                      aria-pressed={isSelected}
                      aria-label={`Ver reflexión del ${value}`}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {viewer.open ? (
        <div className={dailyStyles.modalOverlay} role="presentation" onClick={closeModal}>
          <div
            className={dailyStyles.modal}
            role="dialog"
            aria-modal="true"
            aria-label="Página del libro"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={dailyStyles.modalHeader}>
              <div className={dailyStyles.modalHeading}>
                <span className={styles.kicker}>Fuente del texto</span>
                <h3 className={dailyStyles.modalTitle}>{reflexion?.cita}</h3>
              </div>
              <button
                type="button"
                ref={closeButtonRef}
                className={dailyStyles.modalClose}
                onClick={closeModal}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <div className={dailyStyles.modalBody} ref={modalBodyRef} aria-live="polite">
              {viewer.loading ? (
                <p className={dailyStyles.modalStatus}>Cargando contenido…</p>
              ) : (
                viewer.docs.map((doc, index) => (
                  <Fragment key={doc.file}>
                    {index > 0 && <div className={dailyStyles.mdDivider} aria-hidden="true" />}
                    {doc.ok ? (
                      <DocumentacionAnotada raw={doc.content} fecha={normaliseFecha(reflexion?.fecha) || fecha} />
                    ) : (
                      <p className={dailyStyles.mdError}>No se pudo cargar el archivo ({doc.error}).</p>
                    )}
                  </Fragment>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
