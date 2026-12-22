import {
  ALLOWED_INPUT_TYPES,
  SETTINGS_LIMITS,
  type ExportFormat,
  type OutputFormat,
  type ResolvedFormat,
} from './types'

const integer = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const twoDecimals = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export const FORMAT_LABELS: Record<ResolvedFormat, string> = {
  jpeg: 'JPG',
  png: 'PNG',
  webp: 'WebP',
  avif: 'AVIF',
  gif: 'GIF',
}

export const FORMAT_MIME: Record<ResolvedFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
}

export const FORMAT_EXTENSION: Record<ResolvedFormat, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
  gif: 'gif',
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`

  const kilobytes = bytes / 1024
  if (kilobytes < 1024) {
    return `${(kilobytes < 10 ? oneDecimal : integer).format(kilobytes)} KB`
  }

  const megabytes = kilobytes / 1024
  return `${(megabytes < 10 ? twoDecimals : oneDecimal).format(megabytes)} MB`
}

export function formatDimensions(width: number, height: number): string {
  return `${integer.format(width)} × ${integer.format(height)} px`
}

export function formatMegapixels(width: number, height: number): string {
  const megapixels = (width * height) / 1_000_000
  return `${(megapixels < 10 ? oneDecimal : integer).format(megapixels)} MP`
}

export type SizeChangeKind = 'down' | 'up' | 'same'

export interface SizeChange {
  kind: SizeChangeKind
  percent: number
  short: string
  long: string
}

export function getSizeChange(originalBytes: number, resultBytes: number): SizeChange {
  if (!originalBytes || !resultBytes) {
    return { kind: 'same', percent: 0, short: 'Igual', long: 'Peso similar' }
  }

  const ratio = (resultBytes - originalBytes) / originalBytes
  if (Math.abs(ratio) < 0.005) {
    return { kind: 'same', percent: 0, short: 'Igual', long: 'Peso similar' }
  }

  const percent = Math.max(1, Math.round(Math.abs(ratio) * 100))
  if (ratio < 0) {
    return {
      kind: 'down',
      percent,
      short: `−${integer.format(percent)} %`,
      long: `${integer.format(percent)} % menos de peso`,
    }
  }

  return {
    kind: 'up',
    percent,
    short: `+${integer.format(percent)} %`,
    long: `${integer.format(percent)} % más de peso`,
  }
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${integer.format(count)} ${count === 1 ? singular : plural}`
}

export function getExtension(filename: string): string {
  const match = /\.([a-zA-Z0-9]+)$/.exec(filename.trim())
  return match ? match[1].toLowerCase() : ''
}

export function getBaseName(filename: string): string {
  const trimmed = filename.trim()
  const lastDot = trimmed.lastIndexOf('.')
  return lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed
}

export function sanitizeBaseName(filename: string): string {
  const base = getBaseName(filename)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 120)
  return base || 'imagen'
}

export function formatFromMimeOrName(mime: string, filename: string): ResolvedFormat | null {
  const normalizedMime = mime.toLowerCase().split(';')[0].trim()
  const mimeMap: Record<string, ResolvedFormat> = {
    'image/jpeg': 'jpeg',
    'image/jpg': 'jpeg',
    'image/pjpeg': 'jpeg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/gif': 'gif',
  }
  if (mimeMap[normalizedMime]) return mimeMap[normalizedMime]

  const extensionMap: Record<string, ResolvedFormat> = {
    jpg: 'jpeg',
    jpeg: 'jpeg',
    jpe: 'jpeg',
    png: 'png',
    webp: 'webp',
    avif: 'avif',
    gif: 'gif',
  }
  return extensionMap[getExtension(filename)] ?? null
}

export function validateInputFile(file: Pick<File, 'name' | 'size' | 'type'>): string | null {
  const format = formatFromMimeOrName(file.type, file.name)
  const allowedMime = (ALLOWED_INPUT_TYPES as readonly string[]).includes(
    file.type.toLowerCase(),
  )

  if (!format && !allowedMime) {
    return 'Formato no compatible. Usa JPG, PNG, WebP, AVIF o GIF.'
  }
  if (file.size <= 0) return 'El archivo está vacío.'
  if (file.size > SETTINGS_LIMITS.maxFileBytes) return 'Supera el límite de 50 MB por imagen.'
  return null
}

export function resolveOutputFormat(
  originalMime: string,
  originalName: string,
  selected: OutputFormat,
  avifSupported: boolean,
): ExportFormat {
  if (selected !== 'auto') {
    if (selected === 'avif' && !avifSupported) {
      throw new Error(
        'Tu navegador no puede exportar en AVIF. Elige JPG, PNG o WebP.',
      )
    }
    return selected
  }

  const original = formatFromMimeOrName(originalMime, originalName)
  if (original === 'jpeg' || original === 'png' || original === 'webp') return original
  if (original === 'avif') return avifSupported ? 'avif' : 'webp'
  // Los GIF se exportan como PNG si hay que reconstruirlos (primer fotograma).
  return original === 'gif' ? 'png' : 'jpeg'
}

export function buildOutputFilename(
  originalName: string,
  format: ResolvedFormat,
  suffix = '_suave',
): string {
  return `${sanitizeBaseName(originalName)}${suffix}.${FORMAT_EXTENSION[format]}`
}

export function uniqueFilename(filename: string, used: Set<string>): string {
  if (!used.has(filename.toLowerCase())) {
    used.add(filename.toLowerCase())
    return filename
  }

  const extension = getExtension(filename)
  const base = extension ? filename.slice(0, -(extension.length + 1)) : filename
  let index = 2
  let candidate = ''
  do {
    candidate = `${base}-${index}${extension ? `.${extension}` : ''}`
    index += 1
  } while (used.has(candidate.toLowerCase()))

  used.add(candidate.toLowerCase())
  return candidate
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}
