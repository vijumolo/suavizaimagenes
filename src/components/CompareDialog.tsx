import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ChevronsLeftRight, Download, X } from 'lucide-react'
import {
  FORMAT_LABELS,
  formatBytes,
  formatDimensions,
  formatFromMimeOrName,
  getSizeChange,
} from '../lib/format'
import type { ImageItem } from '../lib/types'

type Zoom = 'fit' | 100 | 200
type RangeStyle = CSSProperties & { '--range-fill': string }

const ZOOM_OPTIONS: { id: Zoom; label: string }[] = [
  { id: 'fit', label: 'Ajustar' },
  { id: 100, label: '100 %' },
  { id: 200, label: '200 %' },
]

interface CompareDialogProps {
  item: ImageItem
  onClose: () => void
  onDownload: (item: ImageItem) => void
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

export function CompareDialog({ item, onClose, onDownload }: CompareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const compareDraggingRef = useRef(false)
  const panRef = useRef<{
    x: number
    y: number
    left: number
    top: number
    pointerId: number
  } | null>(null)

  const [position, setPosition] = useState(50)
  const [zoom, setZoom] = useState<Zoom>('fit')
  const [isDragging, setIsDragging] = useState(false)

  const result = item.result
  if (!result) return null

  const originalFormat = formatFromMimeOrName(item.mime, item.name)
  const originalFormatLabel = originalFormat ? FORMAT_LABELS[originalFormat] : 'Imagen'
  const change = getSizeChange(item.size, result.size)
  const zoomed = zoom !== 'fit'

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) {
      try {
        dialog.showModal()
      } catch {
        dialog.setAttribute('open', '')
      }
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
      if (dialog.open) dialog.close()
    }
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    if (!zoomed) {
      viewport.scrollLeft = 0
      viewport.scrollTop = 0
      return
    }
    const frame = requestAnimationFrame(() => {
      viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2)
      viewport.scrollTop = Math.max(0, (viewport.scrollHeight - viewport.clientHeight) / 2)
    })
    return () => cancelAnimationFrame(frame)
  }, [zoom, zoomed])

  function updatePositionFromClientX(clientX: number) {
    const viewport = viewportRef.current
    if (!viewport) return
    const rect = viewport.getBoundingClientRect()
    if (rect.width <= 0) return
    setPosition(clampPercent(((clientX - rect.left) / rect.width) * 100))
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!zoomed) {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      compareDraggingRef.current = true
      setIsDragging(true)
      updatePositionFromClientX(event.clientX)
      return
    }

    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const viewport = viewportRef.current
    if (!viewport) return
    panRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
      pointerId: event.pointerId,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setIsDragging(true)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (panRef.current) {
      const viewport = viewportRef.current
      if (!viewport) return
      viewport.scrollLeft = panRef.current.left - (event.clientX - panRef.current.x)
      viewport.scrollTop = panRef.current.top - (event.clientY - panRef.current.y)
      return
    }
    if (compareDraggingRef.current) updatePositionFromClientX(event.clientX)
  }

  function endPointerInteraction(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    panRef.current = null
    compareDraggingRef.current = false
    setIsDragging(false)
  }

  function handleDialogClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    if (!inside) onClose()
  }

  const rangeStyle: RangeStyle = { '--range-fill': `${position}%` }
  const roundedPosition = Math.round(position)

  return (
    <dialog
      ref={dialogRef}
      className="compare-dialog"
      aria-labelledby="compare-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onClick={handleDialogClick}
    >
      <div className="compare-shell">
        <header className="compare-header">
          <div className="compare-heading">
            <p className="section-kicker">Antes y después</p>
            <h2 id="compare-title" title={item.name}>
              {item.name}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button compare-close"
            onClick={onClose}
            aria-label="Cerrar comparación"
            autoFocus
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="compare-toolbar">
          <p className="compare-tip">
            <ChevronsLeftRight size={16} aria-hidden="true" />
            {zoomed
              ? 'Arrastra la imagen para moverte. Usa el control inferior para comparar.'
              : 'Arrastra sobre la imagen o usa el control inferior para comparar.'}
          </p>
          <div className="zoom-group" role="group" aria-label="Zoom de la comparación">
            {ZOOM_OPTIONS.map((option) => (
              <button
                key={String(option.id)}
                type="button"
                className={`zoom-button ${zoom === option.id ? 'is-active' : ''}`}
                aria-pressed={zoom === option.id}
                onClick={() => setZoom(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div
          ref={viewportRef}
          className={`compare-viewport ${zoomed ? 'is-zoomed' : 'is-fit'} ${isDragging ? 'is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerInteraction}
          onPointerCancel={endPointerInteraction}
          role="group"
          aria-label="Comparador visual antes y después"
        >
          <div className="compare-stage">
            <div
              className="compare-frame"
              style={
                zoomed
                  ? {
                      width: `${(result.width * zoom) / 100}px`,
                      height: `${(result.height * zoom) / 100}px`,
                    }
                  : undefined
              }
            >
              <img
                className="compare-image compare-image--original"
                src={item.previewUrl}
                alt={`Original de ${item.name}`}
                draggable={false}
              />
              <img
                className="compare-image compare-image--result"
                src={result.url}
                alt={`Resultado suavizado de ${item.name}`}
                draggable={false}
                style={{ clipPath: `inset(0 0 0 ${position}%)` }}
              />
              <span
                className="compare-tag compare-tag--left"
                aria-hidden="true"
                style={{ opacity: position > 8 ? 1 : 0 }}
              >
                Original
              </span>
              <span
                className="compare-tag compare-tag--right"
                aria-hidden="true"
                style={{ opacity: position < 92 ? 1 : 0 }}
              >
                Suavizada
              </span>
              <div
                className="compare-divider"
                style={{ left: `${position}%` }}
                aria-hidden="true"
              >
                <span className="compare-handle">
                  <ChevronsLeftRight size={18} />
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="compare-scrubber">
          <span aria-hidden="true">Original</span>
          <input
            id="compare-position"
            className="range compare-range"
            type="range"
            min={0}
            max={100}
            step={0.1}
            value={position}
            style={rangeStyle}
            onChange={(event) => setPosition(clampPercent(Number(event.target.value)))}
            aria-label="Posición del comparador antes y después"
            aria-valuetext={`${roundedPosition} % original y ${100 - roundedPosition} % suavizada`}
          />
          <span aria-hidden="true">Suavizada</span>
        </div>

        <footer className="compare-footer">
          <div className="compare-stat">
            <span>Original</span>
            <strong>{formatDimensions(item.width, item.height)}</strong>
            <small>
              {formatBytes(item.size)} · {originalFormatLabel}
            </small>
          </div>
          <div className="compare-stat compare-stat--result">
            <span>Resultado</span>
            <strong>{formatDimensions(result.width, result.height)}</strong>
            <small>
              {formatBytes(result.size)} · {FORMAT_LABELS[result.format]}
            </small>
          </div>
          <div className="compare-footer__actions">
            <span className={`delta-chip delta-chip--${change.kind}`}>
              {change.kind === 'same' ? 'Peso similar' : `${change.long}`}
            </span>
            <button type="button" className="btn btn--primary" onClick={() => onDownload(item)}>
              <Download size={17} aria-hidden="true" />
              Descargar resultado
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  )
}
