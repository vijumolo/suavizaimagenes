import {
  FORMAT_MIME,
  buildOutputFilename,
  formatFromMimeOrName,
  resolveOutputFormat,
} from './format'
import {
  SETTINGS_LIMITS,
  type ExportFormat,
  type ImageResult,
  type OutputFormat,
  type ProcessedImage,
  type ResolvedFormat,
  type Settings,
  type SizeMode,
} from './types'

export interface LoadedImage {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

export interface TargetSize {
  width: number
  height: number
}

const integerFormat = new Intl.NumberFormat('es-ES')

/**
 * Calcula el tamaño final sin modificar la proporción salvo que el usuario
 * desbloquee explícitamente la proporción en el modo de medidas.
 */
export function getTargetSize(
  sourceWidth: number,
  sourceHeight: number,
  settings: Pick<Settings, 'sizeMode' | 'percent' | 'width' | 'height' | 'lockAspect'>,
): TargetSize {
  if (sourceWidth < 1 || sourceHeight < 1) {
    throw new Error('La imagen no tiene unas dimensiones válidas.')
  }

  const mode: SizeMode = settings.sizeMode
  let width = sourceWidth
  let height = sourceHeight

  if (mode === 'percent') {
    const scale = Math.min(2, Math.max(0.05, settings.percent / 100))
    width = Math.max(1, Math.round(sourceWidth * scale))
    height = Math.max(1, Math.round(sourceHeight * scale))
  } else if (mode === 'dimensions') {
    const boxWidth =
      settings.width === '' || !Number.isFinite(settings.width)
        ? sourceWidth
        : settings.width
    const boxHeight =
      settings.height === '' || !Number.isFinite(settings.height)
        ? sourceHeight
        : settings.height

    if (settings.lockAspect) {
      const scale = Math.min(boxWidth / sourceWidth, boxHeight / sourceHeight)
      width = Math.min(boxWidth, Math.max(1, Math.round(sourceWidth * scale)))
      height = Math.min(boxHeight, Math.max(1, Math.round(sourceHeight * scale)))
    } else {
      width = Math.max(1, Math.round(boxWidth))
      height = Math.max(1, Math.round(boxHeight))
    }
  }

  return validateTargetSize(width, height)
}

export function validateTargetSize(width: number, height: number): TargetSize {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  ) {
    throw new Error('El tamaño de salida no es válido.')
  }
  if (
    width > SETTINGS_LIMITS.maxOutputSide ||
    height > SETTINGS_LIMITS.maxOutputSide
  ) {
    throw new Error(
      `El resultado supera el máximo de ${integerFormat.format(SETTINGS_LIMITS.maxOutputSide)} px por lado. Reduce el tamaño.`,
    )
  }
  if (width * height > SETTINGS_LIMITS.maxOutputPixels) {
    throw new Error(
      'El resultado supera los 36 megapíxeles permitidos. Reduce un poco el tamaño.',
    )
  }
  return { width, height }
}

export async function supportsAvifEncoding(): Promise<boolean> {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 2
    canvas.height = 2
    const blob = await canvasToBlob(canvas, 'image/avif', 0.8)
    return blob?.type === 'image/avif'
  } catch {
    return false
  }
}

export async function loadImage(file: Blob): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        }
      }
      bitmap.close()
    } catch {
      // Algunos navegadores no aceptan todas las opciones o códecs; probamos con <img>.
    }
  }

  if (typeof document === 'undefined') {
    throw new Error('Este navegador no puede leer la imagen.')
  }

  const url = URL.createObjectURL(file)
  const image = new Image()
  image.decoding = 'async'
  image.src = url
  try {
    await image.decode()
    const width = image.naturalWidth || image.width
    const height = image.naturalHeight || image.height
    if (!width || !height) throw new Error('Dimensiones vacías')
    return {
      source: image,
      width,
      height,
      close: () => URL.revokeObjectURL(url),
    }
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('No se pudo leer la imagen. Prueba con JPG, PNG, WebP, AVIF o GIF.')
  }
}

export async function readImageDimensions(
  file: Blob,
): Promise<{ width: number; height: number }> {
  const loaded = await loadImage(file)
  const { width, height } = loaded
  loaded.close()

  if (width * height > SETTINGS_LIMITS.maxSourcePixels) {
    throw new Error('La imagen supera los 80 megapíxeles permitidos.')
  }
  if (width > SETTINGS_LIMITS.maxSourceSide || height > SETTINGS_LIMITS.maxSourceSide) {
    throw new Error(
      `La imagen supera el máximo de ${integerFormat.format(SETTINGS_LIMITS.maxSourceSide)} px por lado.`,
    )
  }
  return { width, height }
}

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    throw new Error('Tu navegador no tiene memoria suficiente para procesar esta imagen.')
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

function drawWithHighQuality(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, width, height)
}

/**
 * Reduce en pasos de ~2× para evitar aliasing y dibuja el paso final con
 * interpolación de alta calidad del navegador. Después aplica una máscara de
 * enfoque 3×3 (unsharp) que recupera la sensación de nitidez tras el muestreo.
 */
function renderResampled(
  loaded: LoadedImage,
  targetWidth: number,
  targetHeight: number,
  opaqueBackground: boolean,
): HTMLCanvasElement {
  let currentSource: CanvasImageSource = loaded.source
  let currentWidth = loaded.width
  let currentHeight = loaded.height
  let currentCanvas: HTMLCanvasElement | null = null

  while (
    currentWidth / targetWidth >= 2 ||
    currentHeight / targetHeight >= 2
  ) {
    const nextWidth =
      currentWidth / targetWidth >= 2
        ? Math.max(targetWidth, Math.ceil(currentWidth / 2))
        : currentWidth
    const nextHeight =
      currentHeight / targetHeight >= 2
        ? Math.max(targetHeight, Math.ceil(currentHeight / 2))
        : currentHeight

    if (nextWidth === currentWidth && nextHeight === currentHeight) break

    const step = createCanvas(nextWidth, nextHeight)
    drawWithHighQuality(step.context, currentSource, nextWidth, nextHeight)
    releaseCanvas(currentCanvas)
    currentCanvas = step.canvas
    currentSource = step.canvas
    currentWidth = nextWidth
    currentHeight = nextHeight
  }

  const output = createCanvas(targetWidth, targetHeight)
  if (opaqueBackground) {
    output.context.fillStyle = '#ffffff'
    output.context.fillRect(0, 0, targetWidth, targetHeight)
  }
  drawWithHighQuality(output.context, currentSource, targetWidth, targetHeight)
  releaseCanvas(currentCanvas)
  return output.canvas
}

export function applyUnsharpMask(
  imageData: ImageData,
  strength: number,
): ImageData {
  const amount = Math.min(1, Math.max(0, strength)) * 0.65
  if (amount <= 0) return imageData

  const { width, height, data } = imageData
  if (width < 3 || height < 3) return imageData

  const output = new Uint8ClampedArray(data)
  const rowBytes = width * 4

  for (let y = 1; y < height - 1; y += 1) {
    const rowStart = y * rowBytes
    for (let x = 1; x < width - 1; x += 1) {
      const index = rowStart + x * 4
      const up = index - rowBytes
      const down = index + rowBytes
      const left = index - 4
      const right = index + 4

      for (let channel = 0; channel < 3; channel += 1) {
        const center = data[index + channel]
        const neighbors =
          (data[up + channel] +
            data[down + channel] +
            data[left + channel] +
            data[right + channel]) /
          4
        output[index + channel] = center + amount * (center - neighbors)
      }
    }
  }

  return new ImageData(output, width, height)
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error('No se pudo generar el archivo de salida.'))
        },
        mime,
        quality,
      )
    } catch (error) {
      reject(error)
    }
  })
}

export interface ProcessImageOptions {
  originalName: string
  avifSupported: boolean
}

export async function processImageFile(
  file: File,
  settings: Settings,
  options: ProcessImageOptions,
): Promise<ProcessedImage> {
  const startedAt = performance.now()
  const loaded = await loadImage(file)

  try {
    const target = getTargetSize(loaded.width, loaded.height, settings)
    const originalFormat = formatFromMimeOrName(file.type, options.originalName)
    const wantsNoChanges =
      target.width === loaded.width &&
      target.height === loaded.height &&
      settings.sharpen === 0 &&
      settings.format === 'auto'

    // Sin cambios reales devolvemos el archivo original byte a byte.
    if (wantsNoChanges && originalFormat) {
      return {
        blob: file,
        width: loaded.width,
        height: loaded.height,
        size: file.size,
        format: originalFormat,
        extension: originalFormat === 'jpeg' ? 'jpg' : originalFormat,
        filename: buildOutputFilename(
          options.originalName,
          originalFormat,
        ),
        durationMs: performance.now() - startedAt,
        passedThrough: true,
      }
    }

    const format: ExportFormat = resolveOutputFormat(
      file.type,
      options.originalName,
      settings.format as OutputFormat,
      options.avifSupported,
    )
    const mime = FORMAT_MIME[format]
    const sharpen = Math.min(1, Math.max(0, settings.sharpen / 100))

    const canvas = renderResampled(loaded, target.width, target.height, format === 'jpeg')
    try {
      if (sharpen > 0) {
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No se pudo acceder a la imagen para enfocarla.')
        const pixels = context.getImageData(0, 0, target.width, target.height)
        const sharpened = applyUnsharpMask(pixels, sharpen)
        context.putImageData(sharpened, 0, 0)
      }

      const quality = format === 'png' ? undefined : settings.quality / 100
      const blob = await canvasToBlob(canvas, mime, quality)
      if (blob.type !== mime) {
        throw new Error(
          'Tu navegador no puede exportar en ese formato. Prueba con JPG, PNG o WebP.',
        )
      }

      return {
        blob,
        width: target.width,
        height: target.height,
        size: blob.size,
        format,
        extension: format === 'jpeg' ? 'jpg' : format,
        filename: buildOutputFilename(options.originalName, format),
        durationMs: performance.now() - startedAt,
        passedThrough: false,
      }
    } finally {
      releaseCanvas(canvas)
    }
  } finally {
    loaded.close()
  }
}

/** Ayuda a los componentes a previsualizar el resultado antes de procesarlo. */
export function previewTargetSize(
  sourceWidth: number,
  sourceHeight: number,
  settings: Settings,
): TargetSize | null {
  try {
    return getTargetSize(sourceWidth, sourceHeight, settings)
  } catch {
    return null
  }
}

export function attachResultUrl(
  processed: ProcessedImage,
  originalPreviewUrl: string,
): ImageResult {
  if (processed.passedThrough) {
    return {
      ...processed,
      url: originalPreviewUrl,
      ownsUrl: false,
      filename: processed.filename,
    }
  }

  return {
    ...processed,
    url: URL.createObjectURL(processed.blob),
    ownsUrl: true,
    filename: processed.filename,
  }
}

export type { ResolvedFormat }
