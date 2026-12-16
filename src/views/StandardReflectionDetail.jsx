import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/layout/Breadcrumb'
import { FullScreenImage } from '../components/ui/FullScreenImage'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { reflectionPrompts } from '../data/reflectionsContent'
import { api } from '../services/api'
import { reflectionRoute } from '../utils/links'
import { renderRichText } from '../utils/richText'
import styles from './Reflections.module.css'

/**
 * Detalle estándar de reflexión con fuente del texto.
 */
export function StandardReflectionDetail() {
  const { slug = '' } = useParams()
  const [searchParams] = useSearchParams()
  const id = searchParams.get('id') || ''
  const cleanSlug = slug.replace(/\.php$/i, '')
  const identifier = cleanSlug || id

  const [reflection, setReflection] = useState(null)
  const [reflections, setReflections] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    api
      .getReflectionDetail(identifier)
      .then((detail) => {
        if (active) {
          setReflection(detail)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setReflection(null)
          setLoading(false)
        }
      })

    api
      .getReflections({ skip: 0, limit: 500 })
      .then((res) => {
        if (active) {
          const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])
          setReflections(list)
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [identifier])

  const reflectionItems = Array.isArray(reflections) ? reflections : []

  useDocumentTitle(reflection?.titulo || (loading ? 'Cargando...' : 'Reflexión no encontrada'))

  const shareReflection = async () => {
    if (!reflection) {
      return
    }

    const shareSlug = reflection.slogan || identifier || ''
    const shareUrl = shareSlug
      ? `${window.location.origin}/share/reflexion?slug=${encodeURIComponent(shareSlug)}`
      : (reflection.url || window.location.href)
    const imageUrl = reflection.imagen
      ? (String(reflection.imagen).startsWith('http') ? reflection.imagen : `${window.location.origin}/${String(reflection.imagen).replace(/^\/+/, '')}`)
      : ''
    const descripcionText = String(reflection.descripcion || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|blockquote)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim()

    // Título, descripción, imagen y enlace completo al final (URL de share con OG).
    const text = [reflection.titulo, descripcionText, imageUrl, shareUrl]
      .filter((part) => String(part || '').trim())
      .join('\n\n')
      .trim()
    const title = reflection.titulo || 'Reflexión'

    try {
      if (navigator.share) {
        let sharedWithImage = false
        if (imageUrl && navigator.canShare) {
          try {
            const response = await fetch(imageUrl)
            const blob = await response.blob()
            const ext = (blob.type && blob.type.split('/')[1]) || 'jpg'
            const file = new File([blob], `reflexion.${ext}`, { type: blob.type || 'image/jpeg' })
            const data = { title, text, files: [file] }
            if (navigator.canShare(data)) {
              await navigator.share(data)
              sharedWithImage = true
            }
          } catch {
            // fallback a compartir solo texto
          }
        }

        if (!sharedWithImage) {
          await navigator.share({ title, text, url: shareUrl })
        }
        return
      }

      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`
      window.open(waUrl, '_blank', 'noopener,noreferrer')
    } catch (error) {
      if (error?.name === 'AbortError') {
        return
      }
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`
      window.open(waUrl, '_blank', 'noopener,noreferrer')
    }
  }

  if (loading) {
    return (
      <div className={styles.warmPage} style={{ textAlign: 'center', padding: '60px 20px' }}>
        <p>Cargando reflexión...</p>
      </div>
    )
  }

  if (!reflection) {
    return (
      <div>
        <Breadcrumb items={[{ label: 'Inicio', to: '/' }, { label: 'Reflexiones', to: '/reflexiones' }, { label: 'Reflexión no encontrada' }]} />
        <div className={styles.notFound}>
          <h1>Reflexión no encontrada</h1>
          <p>La reflexión solicitada no existe o no está disponible.</p>
          <Link to="/reflexiones">Volver a reflexiones</Link>
        </div>
      </div>
    )
  }

  const index = reflectionItems.findIndex((item) => String(item.id) === String(reflection.id))
  const previous = index > 0 ? reflectionItems[index - 1] : null
  const next = index >= 0 && index < reflectionItems.length - 1 ? reflectionItems[index + 1] : null
  const prompt = reflectionPrompts[reflection.slogan]
  const descripcionHtml = renderRichText(reflection.descripcion)
  const hasArticle = Boolean(descripcionHtml) || Boolean(prompt)

  const imgPath = reflection.imagen || ''
  const imgSrc = imgPath.startsWith('http') ? imgPath : `/${imgPath.replace(/^\/+/, '')}`

  return (
    <div>
      <Breadcrumb
        items={[
          { label: 'Inicio', to: '/' },
          { label: 'Reflexiones', to: '/reflexiones' },
          { label: reflection.titulo },
        ]}
      />

      <div className={styles.detailPage}>
        <section className={styles.detailHero}>
          <figure className={styles.detailMedia}>
            <FullScreenImage
              src={imgSrc}
              alt={reflection.titulo}
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden'
              }}
            />
          </figure>

          <div className={styles.detailBody}>
            {reflection.subtitulo ? (
              <span className={styles.kicker}>{reflection.subtitulo}</span>
            ) : null}
            <h1 className={styles.detailTitle}>{reflection.titulo}</h1>
            <div className={styles.detailActions}>
              <Link className={styles.backLink} to="/reflexiones">
                ← Volver a reflexiones
              </Link>
              <button type="button" className={styles.shareButton} onClick={shareReflection}>
                Compartir
              </button>
            </div>
          </div>
        </section>

        {hasArticle ? (
          <article className={styles.article}>
            <div className={styles.articleBody}>
              <div dangerouslySetInnerHTML={{ __html: descripcionHtml }} />
              {prompt ? (
                <div className={styles.promptBox}>
                  <span>Para reflexionar</span>
                  <p>{prompt}</p>
                </div>
              ) : null}
            </div>
          </article>
        ) : null}

        <nav className={styles.prevNext} aria-label="Navegación entre reflexiones">
          {previous ? (
            <Link to={reflectionRoute(previous)}>
              <span>Anterior</span>
              ← {previous.titulo}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link className={styles.next} to={reflectionRoute(next)}>
              <span>Siguiente</span>
              {next.titulo} →
            </Link>
          ) : null}
        </nav>
      </div>
    </div>
  )
}
