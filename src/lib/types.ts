export type SizeMode = 'percent' | 'dimensions' | 'original'

export type ExportFormat = 'jpeg' | 'png' | 'webp' | 'avif'
export type ResolvedFormat = ExportFormat | 'gif'
export type OutputFormat = 'auto' | ExportFormat

export interface Settings {
  sizeMode: SizeMode
  percent: number
  /** Medidas máximas (o exactas si la proporción está desbloqueada). */
  width: number | ''
  height: number | ''
  lockAspect: boolean
  /** Intensidad del enfoque, de 0 a 100. */
  sharpen: number
  format: OutputFormat
  /** Calidad de codificación para formatos con pérdida, de 50 a 100. */
  quality: number
}

export type ImageStatus = 'ready' | 'processing' | 'done' | 'error'

export interface ImageResult {
  blob: Blob
  url: string
  /** false cuando el resultado reutiliza la URL del original. */
  ownsUrl: boolean
  width: number
  height: number
  size: number
  format: ResolvedFormat
  extension: string
  filename: string
  durationMs: number
  passedThrough: boolean
}

export interface ImageItem {
  id: string
  file: File
  name: string
  size: number
  mime: string
  previewUrl: string
  width: number
  height: number
  status: ImageStatus
  error?: string
  result?: ImageResult
}

export interface ProcessedImage {
  blob: Blob
  width: number
  height: number
  size: number
  format: ResolvedFormat
  extension: string
  filename: string
  durationMs: number
  passedThrough: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  sizeMode: 'percent',
  percent: 75,
  width: '',
  height: '',
  lockAspect: true,
  sharpen: 32,
  format: 'auto',
  quality: 92,
}

export const SETTINGS_LIMITS = {
  minPercent: 5,
  maxPercent: 200,
  minDimension: 1,
  maxDimension: 10000,
  minQuality: 50,
  maxQuality: 100,
  maxFiles: 30,
  maxFileBytes: 50 * 1024 * 1024,
  maxSourcePixels: 80_000_000,
  maxSourceSide: 20_000,
  maxOutputPixels: 36_000_000,
  maxOutputSide: 10_000,
} as const

export const PERCENT_PRESETS = [25, 50, 75, 100] as const

export const INPUT_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/gif,.jpg,.jpeg,.png,.webp,.avif,.gif'

export const ALLOWED_INPUT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const
