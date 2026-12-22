import type { CSSProperties } from 'react'
import {
  Check,
  Image as ImageIcon,
  Link as LinkIcon,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlink,
  Waves,
} from 'lucide-react'
import {
  clamp,
  formatDimensions,
  pluralize,
} from '../lib/format'
import {
  DEFAULT_SETTINGS,
  PERCENT_PRESETS,
  SETTINGS_LIMITS,
  type OutputFormat,
  type Settings,
  type SizeMode,
} from '../lib/types'

type RangeStyle = CSSProperties & { '--range-fill': string }

const SIZE_MODES: { id: SizeMode; label: string }[] = [
  { id: 'percent', label: 'Porcentaje' },
  { id: 'dimensions', label: 'Medidas' },
  { id: 'original', label: 'Original' },
]

const FORMAT_OPTIONS: { id: OutputFormat; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'jpeg', label: 'JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WebP' },
  { id: 'avif', label: 'AVIF' },
]

const FORMAT_HELP: Record<OutputFormat, string> = {
  auto: 'Mantiene el formato original cuando es posible. Si no se puede exportar AVIF, usa WebP; un GIF solo conserva su animación si no se modifica.',
  jpeg: 'Ligero y universal. El fondo transparente se vuelve blanco.',
  png: 'Sin pérdida. Ideal para capturas, gráficos y transparencias.',
  webp: 'Buen equilibrio entre peso y calidad, con soporte de transparencia.',
  avif: 'Archivos muy ligeros en navegadores compatibles.',
}

export interface ProcessingProgress {
  current: number
  total: number
}

interface SettingsPanelProps {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onReset: () => void
  onProcess: () => void
  referenceSize: { width: number; height: number } | null
  avifSupported: boolean
  isProcessing: boolean
  isAdding: boolean
  stale: boolean
  canProcess: boolean
  ctaLabel: string
  progress: ProcessingProgress | null
}

function rangeStyle(value: number, min: number, max: number): RangeStyle {
  const percentage = ((value - min) / (max - min)) * 100
  return { '--range-fill': `${Math.min(100, Math.max(0, percentage))}%` }
}

function sharpenCategory(value: number): string {
  if (value === 0) return 'Sin enfoque'
  if (value <= 30) return 'Sutil'
  if (value <= 60) return 'Equilibrado'
  return 'Definido'
}

export function SettingsPanel({
  settings,
  onChange,
  onReset,
  onProcess,
  referenceSize,
  avifSupported,
  isProcessing,
  isAdding,
  stale,
  canProcess,
  ctaLabel,
  progress,
}: SettingsPanelProps) {
  const isDefault = JSON.stringify(settings) === JSON.stringify(DEFAULT_SETTINGS)
  const isFinished = ctaLabel === 'Resultados listos'
  const progressPercent =
    progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0

  function handleDimension(key: 'width' | 'height', raw: string) {
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 5)
    if (digits === '') {
      onChange({ [key]: '' })
      return
    }

    const value = clamp(Number(digits), SETTINGS_LIMITS.minDimension, SETTINGS_LIMITS.maxDimension)
    if (
      settings.lockAspect &&
      referenceSize &&
      referenceSize.width > 0 &&
      referenceSize.height > 0
    ) {
      const aspect = referenceSize.width / referenceSize.height
      if (key === 'width') {
        const height = clamp(
          Math.round(value / aspect),
          SETTINGS_LIMITS.minDimension,
          SETTINGS_LIMITS.maxDimension,
        )
        onChange({ width: value, height })
      } else {
        const width = clamp(
          Math.round(value * aspect),
          SETTINGS_LIMITS.minDimension,
          SETTINGS_LIMITS.maxDimension,
        )
        onChange({ height: value, width })
      }
      return
    }
    onChange({ [key]: value })
  }

  const percentNote =
    settings.percent < 100
      ? `Cada imagen se reducirá al ${settings.percent} % de su tamaño, sin deformarse.`
      : settings.percent > 100
        ? `Cada imagen se ampliará al ${settings.percent} % de su tamaño. El enfoque resalta el detalle existente.`
        : 'Se mantiene el tamaño original. Puedes ajustar el formato y el enfoque.'

  return (
    <aside className="settings-panel" aria-labelledby="settings-title" aria-busy={isProcessing}>
      <div className="settings-panel__head">
        <div>
          <p className="section-kicker">Paso 2 · Ajusta</p>
          <h2 id="settings-title">Ajustes del lote</h2>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={onReset}
          disabled={isProcessing || isAdding || isDefault}
          title="Volver a los ajustes iniciales"
        >
          <RotateCcw size={14} aria-hidden="true" />
          Restablecer
        </button>
      </div>

      <div className="settings-panel__scroll">
        <fieldset className="settings-panel__fieldset" disabled={isProcessing}>
          <legend className="sr-only">Ajustes de tamaño, enfoque y formato</legend>

        <div className="setting-block">
          <div className="setting-title">
            <span className="setting-title__index" aria-hidden="true">
              01
            </span>
            <h3 id="size-setting-title">Tamaño de salida</h3>
          </div>
          <div className="segmented segmented--three" role="group" aria-labelledby="size-setting-title">
            {SIZE_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`segmented__button ${settings.sizeMode === mode.id ? 'is-active' : ''}`}
                aria-pressed={settings.sizeMode === mode.id}
                onClick={() => onChange({ sizeMode: mode.id })}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {settings.sizeMode === 'percent' && (
            <div className="setting-content">
              <div className="range-header">
                <label htmlFor="percent-range">Escala proporcional</label>
                <output htmlFor="percent-range" className="value-pill">
                  {settings.percent} %
                </output>
              </div>
              <input
                id="percent-range"
                className="range"
                type="range"
                min={SETTINGS_LIMITS.minPercent}
                max={SETTINGS_LIMITS.maxPercent}
                step={1}
                value={settings.percent}
                style={rangeStyle(
                  settings.percent,
                  SETTINGS_LIMITS.minPercent,
                  SETTINGS_LIMITS.maxPercent,
                )}
                onChange={(event) => onChange({ percent: Number(event.target.value) })}
                aria-valuetext={`${settings.percent} por ciento del tamaño original`}
              />
              <div className="range-scale" aria-hidden="true">
                <span>{SETTINGS_LIMITS.minPercent} %</span>
                <span>{SETTINGS_LIMITS.maxPercent} %</span>
              </div>
              <div className="preset-row" role="group" aria-label="Porcentajes rápidos">
                {PERCENT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`preset ${settings.percent === preset ? 'is-active' : ''}`}
                    aria-pressed={settings.percent === preset}
                    onClick={() => onChange({ percent: preset })}
                  >
                    {preset} %
                  </button>
                ))}
              </div>
              <p className="helper">{percentNote}</p>
            </div>
          )}

          {settings.sizeMode === 'dimensions' && (
            <div className="setting-content">
              <div className="dimension-row">
                <label className="field" htmlFor="width-input">
                  <span>Ancho</span>
                  <span className="field__control">
                    <input
                      id="width-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={SETTINGS_LIMITS.maxDimension}
                      value={settings.width}
                      placeholder={referenceSize ? String(referenceSize.width) : 'Original'}
                      onChange={(event) => handleDimension('width', event.target.value)}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <span className="field__unit">px</span>
                  </span>
                </label>
                <button
                  type="button"
                  className={`lock-button ${settings.lockAspect ? 'is-locked' : ''}`}
                  aria-pressed={settings.lockAspect}
                  aria-label={
                    settings.lockAspect
                      ? 'Proporción bloqueada. Pulsa para permitir medidas exactas.'
                      : 'Proporción desbloqueada. Pulsa para conservar la proporción.'
                  }
                  title={settings.lockAspect ? 'Proporción bloqueada' : 'Proporción desbloqueada'}
                  onClick={() => onChange({ lockAspect: !settings.lockAspect })}
                >
                  {settings.lockAspect ? (
                    <LinkIcon size={17} aria-hidden="true" />
                  ) : (
                    <Unlink size={17} aria-hidden="true" />
                  )}
                </button>
                <label className="field" htmlFor="height-input">
                  <span>Alto</span>
                  <span className="field__control">
                    <input
                      id="height-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={SETTINGS_LIMITS.maxDimension}
                      value={settings.height}
                      placeholder={referenceSize ? String(referenceSize.height) : 'Original'}
                      onChange={(event) => handleDimension('height', event.target.value)}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <span className="field__unit">px</span>
                  </span>
                </label>
              </div>
              <p className={`helper ${settings.lockAspect ? '' : 'helper--warning'}`}>
                {settings.lockAspect
                  ? 'Cada foto se ajusta a estas medidas sin deformarse. Si dejas un campo vacío, se usa la medida original.'
                  : 'Las fotos se estirarán hasta estas medidas exactas y podrían deformarse. Si dejas un campo vacío, se usa la original.'}
              </p>
            </div>
          )}

          {settings.sizeMode === 'original' && (
            <div className="setting-content">
              <div className="info-tile">
                <span className="info-tile__icon" aria-hidden="true">
                  <ImageIcon size={19} />
                </span>
                <p>
                  Se conservan el ancho y el alto originales de cada foto.
                  {referenceSize && (
                    <span> Primera imagen: {formatDimensions(referenceSize.width, referenceSize.height)}.</span>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="setting-divider" aria-hidden="true" />

        <div className="setting-block">
          <div className="setting-title">
            <span className="setting-title__index" aria-hidden="true">
              02
            </span>
            <h3 id="sharpen-setting-title">Suavizado y enfoque</h3>
          </div>
          <div className="engine-row">
            <span className="engine-row__icon" aria-hidden="true">
              <Waves size={18} />
            </span>
            <div className="engine-row__copy">
              <strong>Remuestreo progresivo</strong>
              <span>Alta calidad · siempre activo</span>
            </div>
            <span className="engine-row__check" aria-label="Activo" title="Activo">
              <Check size={14} strokeWidth={2.8} aria-hidden="true" />
            </span>
          </div>
          <div className="setting-content">
            <div className="range-header range-header--spaced">
              <label htmlFor="sharpen-range">Enfoque</label>
              <output htmlFor="sharpen-range" className="value-pill">
                {sharpenCategory(settings.sharpen)}
                {settings.sharpen > 0 ? ` · ${settings.sharpen}` : ''}
              </output>
            </div>
            <input
              id="sharpen-range"
              className="range"
              type="range"
              min={0}
              max={100}
              step={1}
              value={settings.sharpen}
              style={rangeStyle(settings.sharpen, 0, 100)}
              onChange={(event) => onChange({ sharpen: Number(event.target.value) })}
              aria-valuetext={`Enfoque ${sharpenCategory(settings.sharpen)}, intensidad ${settings.sharpen} de 100`}
            />
            <div className="range-scale" aria-hidden="true">
              <span>Natural</span>
              <span>Definido</span>
            </div>
            <p className="helper">
              Recupera presencia en bordes y texturas después de reescalar. El enfoque
              resalta el detalle existente; no inventa información.
            </p>
          </div>
        </div>

        <div className="setting-divider" aria-hidden="true" />

        <div className="setting-block">
          <div className="setting-title">
            <span className="setting-title__index" aria-hidden="true">
              03
            </span>
            <h3 id="format-setting-title">Formato y calidad</h3>
          </div>
          <div className="format-grid" role="group" aria-label="Formato de salida">
            {FORMAT_OPTIONS.map((format) => {
              const unavailable = format.id === 'avif' && !avifSupported
              return (
                <button
                  key={format.id}
                  type="button"
                  className={`format-option ${settings.format === format.id ? 'is-active' : ''}`}
                  aria-pressed={settings.format === format.id}
                  disabled={unavailable}
                  title={
                    unavailable
                      ? 'Tu navegador no puede exportar en AVIF'
                      : `Exportar en ${format.label}`
                  }
                  onClick={() => onChange({ format: format.id })}
                >
                  {format.label}
                </button>
              )
            })}
          </div>
          <p className="helper helper--format">{FORMAT_HELP[settings.format]}</p>

          {settings.format !== 'png' && (
            <div className="setting-content quality-block">
              <div className="range-header range-header--spaced">
                <label htmlFor="quality-range">Calidad de exportación</label>
                <output htmlFor="quality-range" className="value-pill">
                  {settings.quality} %
                </output>
              </div>
              <input
                id="quality-range"
                className="range"
                type="range"
                min={SETTINGS_LIMITS.minQuality}
                max={SETTINGS_LIMITS.maxQuality}
                step={1}
                value={settings.quality}
                style={rangeStyle(
                  settings.quality,
                  SETTINGS_LIMITS.minQuality,
                  SETTINGS_LIMITS.maxQuality,
                )}
                onChange={(event) => onChange({ quality: Number(event.target.value) })}
                aria-valuetext={`Calidad de exportación ${settings.quality} por ciento`}
              />
              <p className="helper">
                {settings.format === 'auto'
                  ? 'Se aplica a JPG, WebP y AVIF. PNG y los archivos sin cambios no se recomprimen.'
                  : 'A mayor calidad, más detalle y algo más de peso.'}
              </p>
            </div>
          )}
          </div>
        </fieldset>
      </div>

      <div className="settings-panel__cta">
        {stale && !isProcessing && (
          <div className="stale-chip">
            <RefreshCw size={14} aria-hidden="true" />
            Cambios sin aplicar
          </div>
        )}
        {isProcessing && progress && (
          <>
            <div className="progress-info" aria-live="polite">
              <span>
                Procesando {progress.current} de {pluralize(progress.total, 'imagen', 'imágenes')}
              </span>
              <span>{progressPercent} %</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Progreso del procesamiento"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>
          </>
        )}
        <button
          type="button"
          className="btn btn--primary btn--cta"
          onClick={onProcess}
          disabled={isProcessing || isAdding || !canProcess}
        >
          {isProcessing || isAdding ? (
            <LoaderCircle size={19} className="spin" aria-hidden="true" />
          ) : stale ? (
            <RefreshCw size={18} aria-hidden="true" />
          ) : isFinished ? (
            <Check size={19} strokeWidth={2.6} aria-hidden="true" />
          ) : (
            <Sparkles size={19} aria-hidden="true" />
          )}
          <span>{isAdding ? 'Leyendo imágenes…' : ctaLabel}</span>
        </button>
        <p className="cta-privacy">
          <ShieldCheck size={14} aria-hidden="true" />
          Procesamiento local. Nada se sube a la red.
        </p>
      </div>
    </aside>
  )
}
