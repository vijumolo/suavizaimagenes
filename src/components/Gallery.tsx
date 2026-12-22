import {
  Archive,
  ArrowRight,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  formatBytes,
  getSizeChange,
  pluralize,
} from '../lib/format'
import type { ImageItem, Settings } from '../lib/types'
import { ImageCard } from './ImageCard'

interface GalleryProps {
  items: ImageItem[]
  settings: Settings
  stale: boolean
  eligibleCount: number
  doneCount: number
  isProcessing: boolean
  isAdding: boolean
  isZipping: boolean
  onPick: () => void
  onClear: () => void
  onRemove: (id: string) => void
  onCompare: (id: string) => void
  onDownload: (item: ImageItem) => void
  onDownloadZip: () => void
}

export function Gallery({
  items,
  settings,
  stale,
  eligibleCount,
  doneCount,
  isProcessing,
  isAdding,
  isZipping,
  onPick,
  onClear,
  onRemove,
  onCompare,
  onDownload,
  onDownloadZip,
}: GalleryProps) {
  const activeResults = stale
    ? []
    : items.filter((item) => item.result && item.status === 'done')
  const totalOriginal = activeResults.reduce((total, item) => total + item.size, 0)
  const totalResult = activeResults.reduce(
    (total, item) => total + (item.result?.size ?? 0),
    0,
  )
  const totalChange = getSizeChange(totalOriginal, totalResult)
  const allDone = doneCount > 0 && doneCount === eligibleCount

  return (
    <section className="gallery-panel" aria-labelledby="gallery-title" aria-busy={isProcessing}>
      <header className="gallery-panel__head">
        <div>
          <p className="section-kicker">Paso 3 · Revisa y descarga</p>
          <div className="gallery-panel__title-row">
            <h2 id="gallery-title">Tu lote</h2>
            <span className="count-pill">
              {pluralize(items.length, 'imagen', 'imágenes')}
            </span>
          </div>
        </div>
        <div className="gallery-panel__actions">
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={onPick}
            disabled={isProcessing || isAdding}
          >
            <Plus size={16} aria-hidden="true" />
            Añadir imágenes
          </button>
          <button
            type="button"
            className="text-button text-button--danger"
            onClick={onClear}
            disabled={isProcessing || isAdding}
          >
            <Trash2 size={15} aria-hidden="true" />
            Vaciar
          </button>
        </div>
      </header>

      {stale && eligibleCount > 0 && (
        <div className="stale-notice" role="status">
          <span className="stale-notice__icon" aria-hidden="true">
            <RefreshCw size={17} />
          </span>
          <p>
            <strong>Hay cambios sin aplicar.</strong> Pulsa «Aplicar cambios» en los
            ajustes para actualizar los resultados y la descarga.
          </p>
        </div>
      )}

      {!stale && activeResults.length > 0 && (
        <div className="results-bar" role="status" aria-live="polite">
          <div className="results-bar__lead">
            <span className="results-bar__icon" aria-hidden="true">
              <Sparkles size={18} />
            </span>
            <div>
              <strong>
                {allDone
                  ? 'Lote listo'
                  : `${doneCount} de ${eligibleCount} ${doneCount === 1 ? 'lista' : 'listas'}`}
              </strong>
              <span>
                {allDone
                  ? 'Revisa, compara y descarga tus imágenes.'
                  : 'Puedes descargar las que ya están listas.'}
              </span>
            </div>
          </div>
          <div className="results-bar__stats">
            <div className="stat-inline">
              <span>Peso total</span>
              <strong>
                {formatBytes(totalOriginal)}
                <ArrowRight size={12} aria-hidden="true" />
                {formatBytes(totalResult)}
              </strong>
            </div>
            <span className={`delta-chip delta-chip--${totalChange.kind}`}>
              {totalChange.kind === 'same' ? 'Peso similar' : `${totalChange.short} peso`}
            </span>
          </div>
          <button
            type="button"
            className="btn btn--primary results-bar__cta"
            onClick={onDownloadZip}
            disabled={isZipping || isProcessing || activeResults.length === 0}
          >
            {isZipping ? (
              <LoaderCircle size={18} className="spin" aria-hidden="true" />
            ) : (
              <Archive size={18} aria-hidden="true" />
            )}
            {isZipping ? 'Preparando ZIP…' : 'Descargar todo (.zip)'}
          </button>
        </div>
      )}

      <div className="image-grid">
        {items.map((item) => (
          <ImageCard
            key={item.id}
            item={item}
            settings={settings}
            stale={stale}
            isProcessing={isProcessing}
            isAdding={isAdding}
            onRemove={onRemove}
            onCompare={onCompare}
            onDownload={onDownload}
          />
        ))}
      </div>
    </section>
  )
}
