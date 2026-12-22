import {
  ArrowRight,
  Check,
  CircleAlert,
  Columns2,
  Download,
  LoaderCircle,
  X,
} from 'lucide-react'
import {
  FORMAT_LABELS,
  formatBytes,
  formatDimensions,
  formatFromMimeOrName,
  getSizeChange,
} from '../lib/format'
import { previewTargetSize } from '../lib/imageProcessor'
import type { ImageItem, Settings } from '../lib/types'

interface ImageCardProps {
  item: ImageItem
  settings: Settings
  stale: boolean
  isProcessing: boolean
  isAdding: boolean
  onRemove: (id: string) => void
  onCompare: (id: string) => void
  onDownload: (item: ImageItem) => void
}

export function ImageCard({
  item,
  settings,
  stale,
  isProcessing,
  isAdding,
  onRemove,
  onCompare,
  onDownload,
}: ImageCardProps) {
  const result = item.result
  const isDone = item.status === 'done' && Boolean(result)
  const processing = item.status === 'processing'
  const loadingFailed = item.status === 'error' && item.width === 0
  const displayUrl = result?.url ?? item.previewUrl
  const target = item.width > 0 ? previewTargetSize(item.width, item.height, settings) : null
  const originalFormat = formatFromMimeOrName(item.mime, item.name)
  const change = result ? getSizeChange(item.size, result.size) : null
  const actionsLocked = isProcessing || isAdding || stale
  const hasKnownDimensions = item.width > 0 && item.height > 0

  return (
    <article
      className={`image-card image-card--${item.status}`}
      aria-labelledby={`image-title-${item.id}`}
    >
      <div className="image-card__preview">
        {loadingFailed ? (
          <div className="image-card__placeholder">
            <CircleAlert size={24} aria-hidden="true" />
            <span>No se pudo leer</span>
          </div>
        ) : (
          <img
            className="image-card__image"
            src={displayUrl}
            alt={
              isDone && result
                ? `Resultado suavizado de ${item.name}`
                : `Vista previa de ${item.name}`
            }
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        )}

        <div className="image-card__badges">
          {isDone && !stale && (
            <span className="card-badge card-badge--done">
              <Check size={12} strokeWidth={2.8} aria-hidden="true" />
              Suavizada
            </span>
          )}
          {isDone && stale && <span className="card-badge card-badge--stale">Anterior</span>}
          {processing && (
            <span className="card-badge card-badge--processing">
              <LoaderCircle size={12} className="spin" aria-hidden="true" />
              Procesando
            </span>
          )}
          {item.status === 'ready' && <span className="card-badge card-badge--ready">Original</span>}
          {item.status === 'error' && (
            <span className="card-badge card-badge--error">
              <CircleAlert size={12} aria-hidden="true" />
              Revisar
            </span>
          )}
        </div>

        <button
          type="button"
          className="icon-button image-card__remove"
          onClick={() => onRemove(item.id)}
          disabled={isProcessing || isAdding}
          aria-label={`Quitar ${item.name}`}
          title="Quitar imagen"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {processing && <span className="image-card__processing-line" aria-hidden="true" />}
      </div>

      <div className="image-card__body">
        <h3 className="image-card__name" id={`image-title-${item.id}`} title={item.name}>
          {item.name}
        </h3>

        {item.status === 'error' && (
          <p className="image-card__error" role="status">
            {item.error ?? 'No se pudo procesar esta imagen.'}
          </p>
        )}

        {isDone && result && change ? (
          <>
            <p className="image-card__dims">
              {result.width === item.width && result.height === item.height ? (
                <strong>{formatDimensions(result.width, result.height)}</strong>
              ) : (
                <>
                  <span>{formatDimensions(item.width, item.height)}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                  <strong>{formatDimensions(result.width, result.height)}</strong>
                </>
              )}
            </p>
            <div className="image-card__meta-row">
              <p className="image-card__meta">
                <span>{formatBytes(item.size)}</span>
                <ArrowRight size={12} aria-hidden="true" />
                <span>{formatBytes(result.size)}</span>
                <span className="format-tag">{FORMAT_LABELS[result.format]}</span>
              </p>
              <span className={`delta-chip delta-chip--${change.kind}`}>
                {change.kind === 'same' ? 'Peso similar' : `${change.short} peso`}
              </span>
            </div>
            {result.passedThrough && (
              <p className="image-card__note">Archivo original conservado, sin recomprimir.</p>
            )}
          </>
        ) : (
          hasKnownDimensions && (
            <>
              <p className="image-card__dims">
                <span>{formatDimensions(item.width, item.height)}</span>
                {target &&
                  (target.width !== item.width || target.height !== item.height) && (
                    <>
                      <ArrowRight size={13} aria-hidden="true" />
                      <strong>{formatDimensions(target.width, target.height)}</strong>
                    </>
                  )}
              </p>
              <p className="image-card__meta">
                <span>{formatBytes(item.size)}</span>
                {originalFormat && <span className="format-tag">{FORMAT_LABELS[originalFormat]}</span>}
                {item.status === 'ready' && !target && (
                  <span className="image-card__limit">Supera el límite de salida</span>
                )}
              </p>
            </>
          )
        )}

        <div className="image-card__actions">
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => onCompare(item.id)}
            disabled={!isDone || actionsLocked}
            title={
              stale
                ? 'Aplica los cambios para comparar el resultado actualizado'
                : 'Comparar original y resultado'
            }
          >
            <Columns2 size={16} aria-hidden="true" />
            Comparar
          </button>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => onDownload(item)}
            disabled={!isDone || actionsLocked}
            title={
              stale
                ? 'Aplica los cambios antes de descargar'
                : `Descargar ${result?.filename ?? 'resultado'}`
            }
          >
            <Download size={16} aria-hidden="true" />
            Descargar
          </button>
        </div>
      </div>
    </article>
  )
}
