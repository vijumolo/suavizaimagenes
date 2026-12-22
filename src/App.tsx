import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
} from 'react'
import JSZip from 'jszip'
import { ImagePlus, ShieldCheck } from 'lucide-react'
import { Brand } from './components/Logo'
import { CompareDialog } from './components/CompareDialog'
import { Gallery } from './components/Gallery'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HowItWorks } from './components/HowItWorks'
import { SettingsPanel, type ProcessingProgress } from './components/SettingsPanel'
import { Toasts, type ToastMessage, type ToastTone } from './components/Toasts'
import {
  pluralize,
  uniqueFilename,
  validateInputFile,
} from './lib/format'
import {
  attachResultUrl,
  processImageFile,
  readImageDimensions,
  supportsAvifEncoding,
} from './lib/imageProcessor'
import {
  DEFAULT_SETTINGS,
  INPUT_ACCEPT,
  SETTINGS_LIMITS,
  type ImageItem,
  type Settings,
} from './lib/types'

let imageIdCounter = 0

function createImageId(): string {
  imageIdCounter += 1
  return `img-${Date.now().toString(36)}-${imageIdCounter}`
}

function revokeItemUrls(item: ImageItem): void {
  URL.revokeObjectURL(item.previewUrl)
  if (item.result?.ownsUrl && item.result.url !== item.previewUrl) {
    URL.revokeObjectURL(item.result.url)
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function localDateStamp(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds))
}

function settingsAreEqual(a: Settings | null, b: Settings): boolean {
  return a !== null && JSON.stringify(a) === JSON.stringify(b)
}

function isFileDrag(event: ReactDragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types ?? []).includes('Files')
}

export default function App() {
  const [items, setItems] = useState<ImageItem[]>([])
  const itemsRef = useRef<ImageItem[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [appliedSettings, setAppliedSettings] = useState<Settings | null>(null)
  const [avifSupported, setAvifSupported] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const addingRef = useRef(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState<ProcessingProgress | null>(null)
  const [isZipping, setIsZipping] = useState(false)
  const [compareId, setCompareId] = useState<string | null>(null)
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const dragDepthRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastIdRef = useRef(0)
  const toastTimersRef = useRef<Map<number, number>>(new Map())

  function commitItems(next: ImageItem[] | ((previous: ImageItem[]) => ImageItem[])): void {
    const value = typeof next === 'function' ? next(itemsRef.current) : next
    itemsRef.current = value
    setItems(value)
  }

  useEffect(() => {
    let alive = true
    void supportsAvifEncoding().then((supported) => {
      if (alive) setAvifSupported(supported)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const timers = toastTimersRef.current
    return () => {
      for (const item of itemsRef.current) revokeItemUrls(item)
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
    }
  }, [])

  function dismissToast(id: number): void {
    setToasts((previous) => previous.filter((toast) => toast.id !== id))
    const timer = toastTimersRef.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      toastTimersRef.current.delete(id)
    }
  }

  function addToast(message: string, tone: ToastTone = 'info'): void {
    toastIdRef.current += 1
    const id = toastIdRef.current
    setToasts((previous) => [...previous.slice(-2), { id, message, tone }])
    const timer = window.setTimeout(
      () => {
        setToasts((previous) => previous.filter((toast) => toast.id !== id))
        toastTimersRef.current.delete(id)
      },
      tone === 'error' ? 6500 : 4500,
    )
    toastTimersRef.current.set(id, timer)
  }

  function openPicker(): void {
    if (isProcessing || isAdding) return
    fileInputRef.current?.click()
  }

  async function handleAddFiles(fileList: FileList | File[]): Promise<void> {
    if (addingRef.current || isProcessing) return
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    addingRef.current = true
    setIsAdding(true)

    const newItems: ImageItem[] = []
    const rejections = new Map<string, number>()
    let slotsLeft = Math.max(0, SETTINGS_LIMITS.maxFiles - itemsRef.current.length)
    let omittedForLimit = 0
    let unreadableCount = 0

    try {
      for (const file of incoming) {
        if (slotsLeft <= 0) {
          omittedForLimit += 1
          continue
        }

        const validationError = validateInputFile(file)
        if (validationError) {
          rejections.set(validationError, (rejections.get(validationError) ?? 0) + 1)
          continue
        }

        const previewUrl = URL.createObjectURL(file)
        try {
          const dimensions = await readImageDimensions(file)
          newItems.push({
            id: createImageId(),
            file,
            name: file.name,
            size: file.size,
            mime: file.type,
            previewUrl,
            width: dimensions.width,
            height: dimensions.height,
            status: 'ready',
          })
        } catch (error) {
          unreadableCount += 1
          newItems.push({
            id: createImageId(),
            file,
            name: file.name,
            size: file.size,
            mime: file.type,
            previewUrl,
            width: 0,
            height: 0,
            status: 'error',
            error:
              error instanceof Error
                ? error.message
                : 'No se pudo leer la imagen. Prueba con otro archivo.',
          })
        }
        slotsLeft -= 1
      }

      if (newItems.length > 0) {
        commitItems((previous) => [...previous, ...newItems])
        const firstReadable = newItems.find((item) => item.width > 0)
        if (firstReadable) {
          setSettings((previous) =>
            previous.width === '' && previous.height === ''
              ? {
                  ...previous,
                  width: firstReadable.width,
                  height: firstReadable.height,
                }
              : previous,
          )
        }
      }

      for (const [message, count] of rejections) {
        addToast(
          `${pluralize(count, 'archivo no se añadió', 'archivos no se añadieron')}: ${message}`,
          'error',
        )
      }
      if (omittedForLimit > 0) {
        addToast(
          `El lote admite hasta ${SETTINGS_LIMITS.maxFiles} imágenes. Se omitieron ${pluralize(omittedForLimit, 'archivo', 'archivos')}.`,
          'error',
        )
      }
      if (unreadableCount > 0) {
        addToast(
          `${pluralize(unreadableCount, 'imagen no se pudo leer', 'imágenes no se pudieron leer')}. Revisa las tarjetas del lote.`,
          'error',
        )
      }
    } finally {
      addingRef.current = false
      setIsAdding(false)
    }
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (files.length > 0) void handleAddFiles(files)
  }

  function handleSettingsChange(patch: Partial<Settings>): void {
    setSettings((previous) => {
      const next = { ...previous, ...patch }
      if (
        patch.sizeMode === 'dimensions' &&
        previous.width === '' &&
        previous.height === ''
      ) {
        const reference = itemsRef.current.find((item) => item.width > 0)
        if (reference) {
          next.width = reference.width
          next.height = reference.height
        }
      }
      return next
    })
  }

  function handleResetSettings(): void {
    if (isProcessing || isAdding) return
    setSettings(DEFAULT_SETTINGS)
  }

  function handleRemove(id: string): void {
    if (isProcessing || isAdding) return
    const target = itemsRef.current.find((item) => item.id === id)
    if (!target) return
    revokeItemUrls(target)
    const remaining = itemsRef.current.filter((item) => item.id !== id)
    commitItems(remaining)
    if (compareId === id) setCompareId(null)
    if (remaining.length === 0) {
      setAppliedSettings(null)
      setSettings(DEFAULT_SETTINGS)
    }
  }

  function handleClearAll(): void {
    if (isProcessing || isAdding) return
    for (const item of itemsRef.current) revokeItemUrls(item)
    commitItems([])
    setAppliedSettings(null)
    setSettings(DEFAULT_SETTINGS)
    setCompareId(null)
    setProgress(null)
  }

  async function handleProcess(): Promise<void> {
    if (isProcessing || isAdding) return

    const settingsSnapshot: Settings = { ...settings }
    const staleNow = appliedSettings !== null && !settingsAreEqual(appliedSettings, settingsSnapshot)
    const candidates = itemsRef.current.filter(
      (item) =>
        item.width > 0 &&
        item.height > 0 &&
        (staleNow || item.status !== 'done' || !item.result),
    )
    if (candidates.length === 0) return

    const candidateIds = new Set(candidates.map((item) => item.id))
    const usedNames = new Set<string>()
    if (!staleNow) {
      for (const item of itemsRef.current) {
        if (!candidateIds.has(item.id) && item.result) {
          usedNames.add(item.result.filename.toLowerCase())
        }
      }
    }

    setIsProcessing(true)
    setProgress({ current: 1, total: candidates.length })
    commitItems((previous) =>
      previous.map((item) =>
        candidateIds.has(item.id)
          ? { ...item, status: 'processing', error: undefined }
          : item,
      ),
    )

    await wait(40)

    let successes = 0
    let failures = 0

    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]
      setProgress({ current: index + 1, total: candidates.length })

      try {
        const processed = await processImageFile(candidate.file, settingsSnapshot, {
          originalName: candidate.name,
          avifSupported,
        })
        processed.filename = uniqueFilename(processed.filename, usedNames)

        const current = itemsRef.current.find((item) => item.id === candidate.id)
        if (
          current?.result?.ownsUrl &&
          current.result.url !== current.previewUrl
        ) {
          URL.revokeObjectURL(current.result.url)
        }

        const result = attachResultUrl(
          processed,
          current?.previewUrl ?? candidate.previewUrl,
        )
        commitItems((previous) =>
          previous.map((item) =>
            item.id === candidate.id
              ? { ...item, result, status: 'done', error: undefined }
              : item,
          ),
        )
        successes += 1
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'No se pudo procesar la imagen. Inténtalo de nuevo.'
        const current = itemsRef.current.find((item) => item.id === candidate.id)
        if (
          current?.result?.ownsUrl &&
          current.result.url !== current.previewUrl
        ) {
          URL.revokeObjectURL(current.result.url)
        }
        commitItems((previous) =>
          previous.map((item) =>
            item.id === candidate.id
              ? { ...item, result: undefined, status: 'error', error: message }
              : item,
          ),
        )
        failures += 1
      }

      await wait(20)
    }

    setAppliedSettings(settingsSnapshot)
    setProgress(null)
    setIsProcessing(false)

    if (failures === 0) {
      addToast(
        successes === 1
          ? 'Imagen lista para comparar y descargar.'
          : `${successes} imágenes listas para comparar y descargar.`,
        'success',
      )
    } else if (successes > 0) {
      addToast(
        `${pluralize(successes, 'imagen lista', 'imágenes listas')}; ${pluralize(failures, 'con error', 'con error')}. Revisa las tarjetas.`,
        'error',
      )
    } else {
      addToast(
        'No se pudo procesar ninguna imagen. Revisa el detalle en las tarjetas.',
        'error',
      )
    }
  }

  function handleDownload(item: ImageItem): void {
    if (!item.result) return
    downloadBlob(item.result.blob, item.result.filename)
  }

  async function handleDownloadZip(): Promise<void> {
    if (isZipping || isProcessing) return
    if (appliedSettings !== null && !settingsAreEqual(appliedSettings, settings)) return

    const readyResults = itemsRef.current.filter(
      (item) => item.status === 'done' && item.result,
    )
    if (readyResults.length === 0) return

    setIsZipping(true)
    try {
      const zip = new JSZip()
      for (const item of readyResults) {
        if (item.result) zip.file(item.result.filename, item.result.blob)
      }
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' })
      downloadBlob(blob, `marea-resultados-${localDateStamp(new Date())}.zip`)
      addToast(
        `ZIP listo con ${pluralize(readyResults.length, 'imagen', 'imágenes')}. Revisa tu carpeta de descargas.`,
        'success',
      )
    } catch {
      addToast('No se pudo crear el ZIP. Inténtalo de nuevo.', 'error')
    } finally {
      setIsZipping(false)
    }
  }

  function hasFiles(event: ReactDragEvent<HTMLElement>): boolean {
    return isFileDrag(event)
  }

  function handleDragEnter(event: ReactDragEvent<HTMLDivElement>): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    if (compareId) return
    dragDepthRef.current += 1
    setIsDraggingFiles(true)
  }

  function handleDragOver(event: ReactDragEvent<HTMLDivElement>): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect =
      isProcessing || isAdding || compareId ? 'none' : 'copy'
  }

  function handleDragLeave(event: ReactDragEvent<HTMLDivElement>): void {
    if (!hasFiles(event)) return
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDraggingFiles(false)
  }

  function handleDrop(event: ReactDragEvent<HTMLDivElement>): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragDepthRef.current = 0
    setIsDraggingFiles(false)
    if (compareId || isProcessing || addingRef.current) return
    const files = Array.from(event.dataTransfer.files ?? [])
    if (files.length > 0) void handleAddFiles(files)
  }

  const stale =
    appliedSettings !== null && !settingsAreEqual(appliedSettings, settings)
  const eligibleItems = items.filter((item) => item.width > 0 && item.height > 0)
  const eligibleCount = eligibleItems.length
  const doneCount = eligibleItems.filter(
    (item) => item.status === 'done' && item.result,
  ).length
  const pendingCount = eligibleItems.filter(
    (item) => stale || item.status !== 'done' || !item.result,
  ).length
  const referenceItem = eligibleItems[0]
  const referenceSize = referenceItem
    ? { width: referenceItem.width, height: referenceItem.height }
    : null
  const canProcess = !isProcessing && !isAdding && pendingCount > 0
  const hasPendingErrors =
    items.some((item) => item.status === 'error' && item.width > 0) &&
    !items.some((item) => item.status === 'ready')

  let ctaLabel: string
  if (isProcessing) {
    ctaLabel = progress
      ? `Procesando ${progress.current} de ${pluralize(progress.total, 'imagen', 'imágenes')}…`
      : 'Procesando…'
  } else if (isAdding) {
    ctaLabel = 'Leyendo imágenes…'
  } else if (eligibleCount === 0) {
    ctaLabel = items.length === 0 ? 'Suavizar imágenes' : 'Esperando imágenes'
  } else if (stale) {
    ctaLabel = 'Aplicar cambios'
  } else if (pendingCount === 0) {
    ctaLabel = 'Resultados listos'
  } else if (doneCount > 0) {
    ctaLabel = `Suavizar ${pluralize(pendingCount, 'restante', 'restantes')}`
  } else if (hasPendingErrors) {
    ctaLabel = `Reintentar ${pluralize(pendingCount, 'imagen', 'imágenes')}`
  } else {
    ctaLabel = `Suavizar ${pluralize(pendingCount, 'imagen', 'imágenes')}`
  }

  const compareItem = compareId
    ? (items.find(
        (item) =>
          item.id === compareId &&
          item.status === 'done' &&
          Boolean(item.result),
      ) ?? null)
    : null

  return (
    <div
      className={`app ${isDraggingFiles ? 'is-file-dragging' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        className="sr-only"
        type="file"
        accept={INPUT_ACCEPT}
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileInputChange}
      />

      <Header />

      <main>
        {items.length === 0 ? (
          <div className="container">
            <Hero onPick={openPicker} isAdding={isAdding} />
          </div>
        ) : (
          <section className="workspace" aria-labelledby="workspace-title">
            <div className="container">
              <div className="workspace__head">
                <div>
                  <p className="eyebrow">Tu estudio · todo local</p>
                  <h1 id="workspace-title" className="workspace__title">
                    Ajusta. Suaviza. Descarga.
                  </h1>
                </div>
                <p className="workspace__desc">
                  Los ajustes se aplican a todo el lote. Añade más fotos cuando quieras:
                  también puedes soltarlas en cualquier parte de la página.
                </p>
              </div>

              <div className="workspace__grid">
                <SettingsPanel
                  settings={settings}
                  onChange={handleSettingsChange}
                  onReset={handleResetSettings}
                  onProcess={() => void handleProcess()}
                  referenceSize={referenceSize}
                  avifSupported={avifSupported}
                  isProcessing={isProcessing}
                  isAdding={isAdding}
                  stale={stale}
                  canProcess={canProcess}
                  ctaLabel={ctaLabel}
                  progress={progress}
                />

                <Gallery
                  items={items}
                  settings={settings}
                  stale={stale}
                  eligibleCount={eligibleCount}
                  doneCount={doneCount}
                  isProcessing={isProcessing}
                  isAdding={isAdding}
                  isZipping={isZipping}
                  onPick={openPicker}
                  onClear={handleClearAll}
                  onRemove={handleRemove}
                  onCompare={setCompareId}
                  onDownload={handleDownload}
                  onDownloadZip={() => void handleDownloadZip()}
                />
              </div>
            </div>
          </section>
        )}

        <div className="container">
          <HowItWorks />
        </div>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <Brand compact />
          <p className="site-footer__privacy">
            <ShieldCheck size={15} aria-hidden="true" />
            Tus imágenes se procesan en tu navegador. Nunca se envían a un servidor.
          </p>
          <p className="site-footer__note">Hecho con calma para cuidar cada detalle.</p>
        </div>
      </footer>

      {isDraggingFiles && !compareId && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay__card">
            <span className="drop-overlay__icon">
              <ImagePlus size={28} />
            </span>
            <strong>
              {isProcessing
                ? 'Espera a que termine el procesamiento'
                : 'Suelta tus imágenes para añadirlas'}
            </strong>
            <span>
              {isProcessing
                ? 'Después podrás sumarlas al lote.'
                : 'Se añadirán al final de tu lote actual.'}
            </span>
          </div>
        </div>
      )}

      {compareItem && (
        <CompareDialog
          key={compareItem.id}
          item={compareItem}
          onClose={() => setCompareId(null)}
          onDownload={handleDownload}
        />
      )}

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
