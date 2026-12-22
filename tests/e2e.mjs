import { chromium } from 'playwright-core'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const JSZip = require('../node_modules/jszip/dist/jszip.min.js')

const CHROME =
  process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtures = path.join(root, 'tests', 'fixtures')
const outDir = path.join(root, 'tests', 'test-results')
const screenshotsDir = path.join(root, 'tests', 'screenshots')
const downloadsDir = path.join(outDir, 'downloads')
const appUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href
const fx = (name) => path.join(fixtures, name)

await rm(outDir, { recursive: true, force: true })
await mkdir(downloadsDir, { recursive: true })
await mkdir(screenshotsDir, { recursive: true })

const diagnostics = []
const summary = { checks: [], downloads: [], errors: [] }
let checkCount = 0

function check(condition, label, detail = '') {
  checkCount += 1
  if (!condition) {
    throw new Error(`FALLO: ${label}${detail ? ` — ${detail}` : ''}`)
  }
  summary.checks.push(label)
  console.log(`✓ ${label}`)
}

async function openPage(browser, viewport, options = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
    locale: 'es-ES',
    hasTouch: Boolean(options.mobile),
    isMobile: Boolean(options.mobile),
    acceptDownloads: true,
  })
  const page = await context.newPage()
  const label = options.label ?? `${viewport.width}x${viewport.height}`
  page.on('console', (message) => {
    if (message.type() === 'error') diagnostics.push(`[console error · ${label}] ${message.text()}`)
  })
  page.on('pageerror', (error) => diagnostics.push(`[pageerror · ${label}] ${error.message}`))
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? 'desconocido'
    if (!failure.includes('ERR_ABORTED')) {
      diagnostics.push(`[requestfailed · ${label}] ${request.url()} (${failure})`)
    }
  })
  await page.goto(appUrl, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  return { context, page, label }
}

async function screenshot(page, name, fullPage = true) {
  if (fullPage) {
    // Fuerza la carga de imágenes lazy y vuelve arriba antes de la captura.
    const previousBehavior = await page.evaluate(() => {
      const html = document.documentElement
      const before = html.style.scrollBehavior
      html.style.scrollBehavior = 'auto'
      return before
    })
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight)
    const viewportHeight = await page.evaluate(() => window.innerHeight)
    for (let y = 0; y < pageHeight; y += Math.max(240, Math.floor(viewportHeight * 0.75))) {
      await page.evaluate((top) => window.scrollTo(0, top), y)
      await page.waitForTimeout(55)
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(80)
    await page.evaluate(async () => {
      const images = [...document.images]
      await Promise.all(
        images.map(async (image) => {
          try {
            await image.decode()
          } catch {
            // Las imágenes corruptas de prueba no se pueden decodificar.
          }
        }),
      )
    })
    await page.waitForTimeout(100)
    await page.evaluate((before) => {
      window.scrollTo(0, 0)
      document.documentElement.style.scrollBehavior = before
    }, previousBehavior)
    await page.waitForTimeout(40)
  }
  const file = path.join(screenshotsDir, name)
  await page.screenshot({ path: file, fullPage, animations: 'disabled' })
  return file
}

async function assertNoOverflow(page, label) {
  const info = await page.evaluate(() => {
    const width = window.innerWidth
    const offenders = []
    for (const element of document.querySelectorAll('body *')) {
      if (element.classList.contains('sr-only')) continue
      const style = getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') continue
      const rect = element.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      if (rect.right > width + 1.5 || rect.left < -1.5) {
        offenders.push({
          tag: element.tagName,
          className: String(element.className).slice(0, 90),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        })
      }
    }
    return {
      viewport: width,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      offenders: offenders.slice(0, 12),
    }
  })
  check(
    info.documentWidth <= info.viewport + 1 && info.offenders.length === 0,
    `Sin desbordamiento horizontal · ${label}`,
    JSON.stringify(info),
  )
}

async function setRange(locator, value) {
  await locator.evaluate((element, nextValue) => {
    const prototype = Object.getPrototypeOf(element)
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
    setter?.call(element, String(nextValue))
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

async function waitForCta(page, name, timeout = 20000) {
  const button = page.locator('.btn--cta')
  await button.waitFor({ state: 'visible', timeout })
  await page.waitForFunction(
    (expected) => {
      const target = document.querySelector('.btn--cta')
      return Boolean(
        target &&
          !target.hasAttribute('disabled') &&
          target.textContent?.replace(/\s+/g, ' ').trim() === expected,
      )
    },
    name,
    { timeout },
  )
  return button
}

async function waitForFinished(page, timeout = 90000) {
  await page.waitForFunction(
    () => {
      const lead = document.querySelector('.results-bar__lead strong')
      const cta = document.querySelector('.btn--cta')
      return (
        lead?.textContent?.trim() === 'Lote listo' &&
        cta?.textContent?.replace(/\s+/g, ' ').trim() === 'Resultados listos' &&
        Boolean(cta?.hasAttribute('disabled'))
      )
    },
    { timeout },
  )
}

async function attachFiles(page, names) {
  await page.locator('input[type=file]').setInputFiles(names.map(fx))
}

async function saveDownload(page, action, filename) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), action()])
  const failure = await download.failure()
  check(failure === null, `Descarga completada · ${filename}`, failure ?? '')
  const target = path.join(downloadsDir, filename)
  await download.saveAs(target)
  const info = await stat(target)
  check(info.size > 0, `Archivo descargado con contenido · ${filename}`)
  summary.downloads.push({ filename: download.suggestedFilename(), path: target, bytes: info.size })
  return { path: target, suggestedFilename: download.suggestedFilename(), bytes: info.size }
}

function normalizedText(text) {
  return text.replace(/\s+/g, ' ').trim()
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true })

try {
  /* ---------------------------------------------------------------------
   * 1. Escritorio: flujo principal, comparador, ZIP y cambios de ajustes.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1440, height: 1000 }, { label: 'escritorio' })
    await page.waitForSelector('#hero-title')
    check(
      (await page.locator('#hero-title').innerText()).includes('Conserva el detalle.'),
      'Portada en español con propuesta de valor',
    )
    const fonts = await page.evaluate(() => ({
      serif: document.fonts.check('16px "Instrument Serif"'),
      sans: document.fonts.check('16px "Manrope Variable"'),
    }))
    check(fonts.serif && fonts.sans, 'Tipografías locales cargadas sin red', JSON.stringify(fonts))
    await assertNoOverflow(page, 'inicio 1440')
    await screenshot(page, '01-escritorio-inicio.png')

    await attachFiles(page, ['atardecer.jpg', 'hoja.png', 'calma.png'])
    await waitForCta(page, 'Suavizar 3 imágenes')
    check((await page.locator('.image-card').count()) === 3, 'Se añaden tres imágenes al lote')
    const avifEnabled = await page.locator('.format-option', { hasText: 'AVIF' }).isEnabled()
    console.log(`  · Exportación AVIF disponible en Chrome: ${avifEnabled}`)
    await page.waitForTimeout(200)
    await assertNoOverflow(page, 'lote 1440')
    await screenshot(page, '02-escritorio-lote.png')
    const cardsBefore = await page.locator('.image-card').allInnerTexts()
    check(cardsBefore[0].includes('1800 × 1200 px'), 'Vista previa de salida · atardecer al 75 %')
    check(cardsBefore[1].includes('1350 × 900 px'), 'Vista previa de salida · hoja al 75 %')
    check(cardsBefore[2].includes('1200 × 1500 px'), 'Vista previa de salida · póster al 75 %')

    await (await waitForCta(page, 'Suavizar 3 imágenes')).click()
    await waitForFinished(page)
    check(true, 'Procesamiento de tres imágenes hasta «Lote listo»')
    check((await page.locator('.card-badge--done').count()) === 3, 'Las tres tarjetas muestran «Suavizada»')
    await assertNoOverflow(page, 'resultados 1440')
    await screenshot(page, '03-escritorio-resultados.png')
    await screenshot(page, '03b-escritorio-resultados-viewport.png', false)

    const cardsAfter = await page.locator('.image-card').allInnerTexts()
    check(cardsAfter[0].includes('1800 × 1200 px') && cardsAfter[0].includes('JPG'), 'Resultado JPG con dimensiones correctas')
    check(cardsAfter[1].includes('1350 × 900 px') && cardsAfter[1].includes('PNG'), 'Resultado PNG con dimensiones correctas')
    check(cardsAfter[2].includes('1200 × 1500 px') && cardsAfter[2].includes('PNG'), 'Resultado del póster con dimensiones correctas')
    console.log('  · Tarjeta 1: ' + normalizedText(cardsAfter[0]))
    console.log('  · Tarjeta 2: ' + normalizedText(cardsAfter[1]))
    console.log('  · Tarjeta 3: ' + normalizedText(cardsAfter[2]))

    // Descarga individual.
    const firstCard = page.locator('.image-card').nth(0)
    const singleDownload = await saveDownload(
      page,
      () => firstCard.getByRole('button', { name: 'Descargar', exact: true }).click(),
      'atardecer_suave.jpg',
    )
    check(singleDownload.suggestedFilename === 'atardecer_suave.jpg', 'Nombre de descarga individual esperado')

    // ZIP completo.
    const zipDownload = await saveDownload(
      page,
      () => page.getByRole('button', { name: 'Descargar todo (.zip)', exact: true }).click(),
      'resultados.zip',
    )
    check(/^marea-resultados-\d{4}-\d{2}-\d{2}\.zip$/.test(zipDownload.suggestedFilename), 'Nombre del ZIP con fecha local')
    const zip = await JSZip.loadAsync(await readFile(zipDownload.path))
    const zipNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir).sort()
    check(
      JSON.stringify(zipNames) === JSON.stringify(['atardecer_suave.jpg', 'calma_suave.png', 'hoja_suave.png']),
      'El ZIP contiene los tres resultados con nombres únicos',
      JSON.stringify(zipNames),
    )
    const zipFirst = await zip.file('atardecer_suave.jpg').async('nodebuffer')
    const singleBytes = await readFile(singleDownload.path)
    check(zipFirst.equals(singleBytes), 'El archivo dentro del ZIP coincide con la descarga individual')

    // Comparador antes / después.
    await firstCard.getByRole('button', { name: 'Comparar', exact: true }).click()
    const dialog = page.locator('dialog.compare-dialog')
    await dialog.waitFor({ state: 'visible' })
    check(await dialog.evaluate((element) => element.open), 'El comparador se abre como diálogo modal')
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.compare-image')]
      return images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0)
    })
    const compareImages = await page.locator('.compare-image').evaluateAll((images) =>
      images.map((image) => ({ width: image.naturalWidth, height: image.naturalHeight })),
    )
    console.log('  · Imágenes del comparador: ' + JSON.stringify(compareImages))
    check(
      compareImages[0].width === 2400 && compareImages[1].width === 1800,
      'El comparador carga el original y el resultado reales',
    )
    await screenshot(page, '04-escritorio-comparador.png', false)

    const compareRange = page.locator('#compare-position')
    await setRange(compareRange, 32)
    check(
      (await page.locator('.compare-divider').evaluate((element) => element.style.left)) === '32%',
      'El control deslizante mueve el divisor del comparador',
    )
    const zoomGroup = page.locator('.zoom-group')
    await zoomGroup.getByRole('button', { name: '100 %', exact: true }).click()
    const frame100 = await page.locator('.compare-frame').evaluate((element) => ({
      width: element.style.width,
      height: element.style.height,
    }))
    check(frame100.width === '1800px' && frame100.height === '1200px', 'Zoom 100 % usa el tamaño real del resultado', JSON.stringify(frame100))
    await screenshot(page, '05-escritorio-comparador-100.png', false)
    await zoomGroup.getByRole('button', { name: '200 %', exact: true }).click()
    const frame200 = await page.locator('.compare-frame').evaluate((element) => ({
      width: element.style.width,
      scrollWidth: element.parentElement?.parentElement?.scrollWidth,
      clientWidth: element.parentElement?.parentElement?.clientWidth,
    }))
    check(frame200.width === '3600px', 'Zoom 200 % amplía al doble del resultado', JSON.stringify(frame200))
    check((frame200.scrollWidth ?? 0) > (frame200.clientWidth ?? 0), 'El visor con zoom permite desplazarse')
    await zoomGroup.getByRole('button', { name: 'Ajustar', exact: true }).click()
    const frameFit = await page.locator('.compare-frame').evaluate((element) => element.style.width)
    check(frameFit === '', 'El modo Ajustar vuelve a encajar la imagen')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    check(
      (await page.evaluate(() => document.body.style.overflow)) === '',
      'Al cerrar el comparador se restaura el desplazamiento de la página',
    )

    // Ajustes pendientes: medidas + WebP + calidad.
    await page.getByRole('button', { name: 'Medidas', exact: true }).click()
    const widthInput = page.locator('#width-input')
    const heightInput = page.locator('#height-input')
    check((await widthInput.inputValue()) === '2400' && (await heightInput.inputValue()) === '1600', 'El modo Medidas parte de la primera imagen')
    await widthInput.fill('1200')
    await page.waitForFunction(() => document.querySelector('#height-input')?.value === '800')
    check((await heightInput.inputValue()) === '800', 'La proporción bloqueada calcula el alto automáticamente')
    check(await page.locator('.stale-notice').isVisible(), 'Cambiar ajustes marca los resultados como pendientes')
    check(
      (await page.getByRole('button', { name: 'Aplicar cambios', exact: true }).isEnabled()),
      'El botón principal pasa a «Aplicar cambios»',
    )
    check((await page.locator('.results-bar').count()) === 0, 'Se ocultan las métricas antiguas mientras hay cambios sin aplicar')
    check(
      await firstCard.getByRole('button', { name: 'Descargar', exact: true }).isDisabled(),
      'No se descargan resultados desactualizados',
    )
    await screenshot(page, '06-escritorio-ajustes-pendientes.png')

    await page.locator('.format-option', { hasText: 'WebP' }).click()
    await setRange(page.locator('#quality-range'), 80)
    check(
      (await page.locator('output[for="quality-range"]').innerText()).includes('80'),
      'El control de calidad se actualiza a 80 %',
    )
    await page.getByRole('button', { name: 'Aplicar cambios', exact: true }).click()
    await waitForFinished(page)
    const cardsWebp = await page.locator('.image-card').allInnerTexts()
    check(cardsWebp[0].includes('1200 × 800 px') && cardsWebp[0].includes('WEBP'), 'Resultado WebP · atardecer 1200 × 800')
    check(cardsWebp[1].includes('1200 × 800 px') && cardsWebp[1].includes('WEBP'), 'Resultado WebP · hoja 1200 × 800')
    check(cardsWebp[2].includes('640 × 800 px') && cardsWebp[2].includes('WEBP'), 'Resultado WebP · póster 640 × 800 sin deformar')
    check((await page.locator('.stale-notice').count()) === 0, 'Al aplicar cambios desaparece el aviso de pendientes')
    await assertNoOverflow(page, 'resultados WebP 1440')
    await screenshot(page, '07-escritorio-resultados-webp.png')

    const webpZip = await saveDownload(
      page,
      () => page.getByRole('button', { name: 'Descargar todo (.zip)', exact: true }).click(),
      'resultados-webp.zip',
    )
    const webpArchive = await JSZip.loadAsync(await readFile(webpZip.path))
    check(
      JSON.stringify(Object.keys(webpArchive.files).filter((name) => !webpArchive.files[name].dir).sort()) ===
        JSON.stringify(['atardecer_suave.webp', 'calma_suave.webp', 'hoja_suave.webp']),
      'El segundo ZIP contiene los archivos WebP regenerados',
    )

    // Valores accesibles básicos de los campos.
    await page.locator('.lock-button').click()
    check(
      (await page.getByText(/podrían deformarse/).count()) > 0 &&
        (await page.locator('.lock-button').getAttribute('aria-pressed')) === 'false',
      'Desbloquear la proporción avisa del posible estiramiento',
    )
    await page.locator('.lock-button').click()
    await page.getByRole('button', { name: 'PNG', exact: true }).click()
    check((await page.locator('#quality-range').count()) === 0, 'PNG oculta el control de calidad con pérdida')
    await page.getByRole('button', { name: 'Restablecer', exact: true }).click()
    check(
      (await page.locator('#percent-range').inputValue()) === '75' &&
        (await page.locator('.format-option.is-active').innerText()) === 'Auto',
      'Restablecer devuelve los ajustes iniciales',
    )
    check(await page.locator('.stale-notice').isVisible(), 'Tras restablecer, los cambios quedan pendientes')

    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 2. Formatos especiales: GIF (primer fotograma), WebP y AVIF.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1280, height: 900 }, { label: 'formatos' })
    await attachFiles(page, ['movimiento.gif', 'hoja.webp', 'calma.avif'])
    await waitForCta(page, 'Suavizar 3 imágenes')
    await (await waitForCta(page, 'Suavizar 3 imágenes')).click()
    await waitForFinished(page)
    const specialCards = await page.locator('.image-card').allInnerTexts()
    console.log('  · GIF: ' + normalizedText(specialCards[0]))
    console.log('  · WebP: ' + normalizedText(specialCards[1]))
    console.log('  · AVIF: ' + normalizedText(specialCards[2]))
    check(specialCards[0].includes('360 × 270 px') && specialCards[0].includes('PNG'), 'GIF redimensionado se convierte en PNG (primer fotograma)')
    check(specialCards[1].includes('1350 × 900 px') && specialCards[1].includes('WEBP'), 'WebP conserva su formato al redimensionar')
    const avifCanExport = await page.locator('.format-option', { hasText: 'AVIF' }).isEnabled()
    check(
      avifCanExport
        ? specialCards[2].includes('600 × 750 px') && specialCards[2].includes('AVIF')
        : specialCards[2].includes('600 × 750 px') && specialCards[2].includes('WEBP'),
      'AVIF se decodifica y se exporta en un formato disponible',
    )
    for (const [index, name] of ['gif', 'webp', 'avif'].entries()) {
      await saveDownload(
        page,
        () => page.locator('.image-card').nth(index).getByRole('button', { name: 'Descargar', exact: true }).click(),
        `formato-${name}.bin`,
      )
    }
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 3. Sin cambios: archivo original conservado byte a byte.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1280, height: 900 }, { label: 'sin-cambios' })
    await attachFiles(page, ['atardecer.jpg', 'hoja.png'])
    await waitForCta(page, 'Suavizar 2 imágenes')
    await page.getByRole('button', { name: 'Original', exact: true }).click()
    await setRange(page.locator('#sharpen-range'), 0)
    await page.getByRole('button', { name: 'Suavizar 2 imágenes', exact: true }).click()
    await waitForFinished(page)
    const unchangedCards = await page.locator('.image-card').allInnerTexts()
    check(
      unchangedCards.every((text) => text.includes('Archivo original conservado, sin recomprimir.')),
      'Sin reescalado, sin enfoque y en Auto se conserva el archivo original',
    )
    check(
      normalizedText(unchangedCards[0]).includes('Peso similar') &&
        normalizedText(unchangedCards[1]).includes('Peso similar'),
      'Los archivos sin cambios no aumentan ni reducen su peso',
    )
    const unchangedDownload = await saveDownload(
      page,
      () => page.locator('.image-card').nth(0).getByRole('button', { name: 'Descargar', exact: true }).click(),
      'sin-cambios-atardecer.jpg',
    )
    check(
      Buffer.compare(await readFile(unchangedDownload.path), await readFile(fx('atardecer.jpg'))) === 0,
      'El archivo descargado sin cambios es idéntico al original',
    )
    const unchangedZipDownload = await saveDownload(
      page,
      () => page.getByRole('button', { name: 'Descargar todo (.zip)', exact: true }).click(),
      'sin-cambios.zip',
    )
    const unchangedZip = await JSZip.loadAsync(await readFile(unchangedZipDownload.path))
    const fromZip = await unchangedZip.file('hoja_suave.png').async('nodebuffer')
    check(Buffer.compare(fromZip, await readFile(fx('hoja.png'))) === 0, 'El PNG sin cambios del ZIP también es idéntico al original')
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 4. Validación de archivos y recuperación de errores.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1280, height: 900 }, { label: 'errores' })
    await attachFiles(page, ['atardecer.jpg', 'notas.txt', 'corrupta.jpg'])
    await waitForCta(page, 'Suavizar 1 imagen')
    check((await page.locator('.image-card').count()) === 2, 'Los archivos inválidos se rechazan sin ocupar tarjetas')
    const galleryText = await page.locator('.gallery-panel').innerText()
    check(!galleryText.includes('notas.txt'), 'El archivo de texto no entra en el lote')
    check((await page.locator('.image-card--error').count()) === 1, 'La imagen corrupta queda marcada como error legible')
    check(
      (await page.locator('.toast--error').count()) >= 1,
      'Se muestran avisos claros para los archivos rechazados o ilegibles',
    )
    const initialToasts = await page.locator('.toast').allInnerTexts()
    console.log('  · Avisos: ' + JSON.stringify(initialToasts.map(normalizedText)))

    await page.getByRole('button', { name: 'Medidas', exact: true }).click()
    await page.locator('.lock-button').click()
    await page.locator('#width-input').fill('10000')
    await page.locator('#height-input').fill('10000')
    await (await waitForCta(page, 'Suavizar 1 imagen')).click()
    await page.waitForFunction(() => document.querySelector('.btn--cta')?.textContent?.includes('Reintentar 1 imagen'), null, {
      timeout: 30000,
    })
    const errorCardText = await page.locator('.image-card').first().innerText()
    check(/36 megapíxeles/.test(errorCardText), 'Un resultado demasiado grande explica el límite y no bloquea la app', normalizedText(errorCardText))
    check((await page.locator('.card-badge--error').count()) >= 1, 'El error de procesamiento queda visible en la tarjeta')
    await screenshot(page, '08-escritorio-errores.png')

    await page.locator('#width-input').fill('800')
    await page.locator('#height-input').fill('600')
    await (await waitForCta(page, 'Aplicar cambios')).click()
    await waitForFinished(page)
    const recovered = await page.locator('.image-card').first().innerText()
    check(recovered.includes('800 × 600 px') && recovered.includes('Suavizada'), 'Corregir las medidas permite recuperarse y procesar la imagen')
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 4b. Orientación EXIF de una foto de móvil.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1280, height: 900 }, { label: 'exif' })
    await attachFiles(page, ['rotada_exif.jpg'])
    await waitForCta(page, 'Suavizar 1 imagen')
    const exifBefore = await page.locator('.image-card').first().innerText()
    check(
      exifBefore.includes('800 × 1200 px') && exifBefore.includes('600 × 900 px'),
      'EXIF: una foto 1200 × 800 con orientación 6 se interpreta como 800 × 1200 px',
      normalizedText(exifBefore),
    )
    await (await waitForCta(page, 'Suavizar 1 imagen')).click()
    await waitForFinished(page)
    const exifDownload = await saveDownload(
      page,
      () => page.locator('.image-card').first().getByRole('button', { name: 'Descargar', exact: true }).click(),
      'rotada_exif_suave.jpg',
    )
    check(exifDownload.suggestedFilename === 'rotada_exif_suave.jpg', 'EXIF: nombre de salida esperado')
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 5. Móvil: portada, lote, resultados y comparador a 390 px.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(
      browser,
      { width: 390, height: 844 },
      { label: 'móvil 390', deviceScaleFactor: 2, mobile: true },
    )
    await page.waitForSelector('#hero-title')
    await assertNoOverflow(page, 'inicio 390')
    await screenshot(page, '09-movil-inicio.png')

    await attachFiles(page, ['atardecer.jpg', 'hoja.png', 'calma.png'])
    await waitForCta(page, 'Suavizar 3 imágenes')
    await assertNoOverflow(page, 'lote 390')
    await screenshot(page, '10-movil-lote.png')

    await (await waitForCta(page, 'Suavizar 3 imágenes')).click()
    await waitForFinished(page)
    await assertNoOverflow(page, 'resultados 390')
    await screenshot(page, '11-movil-resultados.png')

    const firstCard = page.locator('.image-card').nth(0)
    await firstCard.getByRole('button', { name: 'Comparar', exact: true }).click()
    const dialog = page.locator('dialog.compare-dialog')
    await dialog.waitFor({ state: 'visible' })
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.compare-image')]
      return images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0)
    })
    const dialogMetrics = await page.evaluate(() => {
      const element = document.querySelector('.compare-dialog')
      const rect = element.getBoundingClientRect()
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, viewportWidth: innerWidth, viewportHeight: innerHeight }
    })
    check(
      dialogMetrics.left >= -1 &&
        dialogMetrics.right <= dialogMetrics.viewportWidth + 1 &&
        dialogMetrics.top >= -1 &&
        dialogMetrics.bottom <= dialogMetrics.viewportHeight + 1,
      'El comparador cabe dentro de la pantalla móvil',
      JSON.stringify(dialogMetrics),
    )
    await screenshot(page, '12-movil-comparador.png', false)
    await setRange(page.locator('#compare-position'), 74)
    check((await page.locator('.compare-divider').evaluate((element) => element.style.left)) === '74%', 'El comparador también responde en móvil')
    await page.locator('.compare-close').click()
    await dialog.waitFor({ state: 'detached' })

    await page.setViewportSize({ width: 360, height: 800 })
    await page.waitForTimeout(150)
    await assertNoOverflow(page, 'resultados 360')
    await screenshot(page, '13-movil-360-resultados.png')
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 6. Auditoría de anchos intermedios con una imagen.
   * ------------------------------------------------------------------- */
  for (const width of [320, 768, 820, 1024, 1180, 1920]) {
    const height = width <= 320 ? 700 : width <= 820 ? 1000 : 900
    const { context, page } = await openPage(browser, { width, height }, { label: `ancho ${width}` })
    await assertNoOverflow(page, `inicio ${width}`)
    await attachFiles(page, ['hoja.png'])
    await waitForCta(page, 'Suavizar 1 imagen')
    await assertNoOverflow(page, `lote ${width}`)
    await (await waitForCta(page, 'Suavizar 1 imagen')).click()
    await waitForFinished(page)
    await assertNoOverflow(page, `resultados ${width}`)
    if ([768, 1024].includes(width)) {
      await screenshot(page, `14-tableta-${width}-resultados.png`, false)
    }
    if (width === 320) {
      await screenshot(page, '15-movil-320-resultados.png', false)
    }
    await context.close()
  }

  /* ---------------------------------------------------------------------
   * 7. Arrastrar y soltar en la portada.
   * ------------------------------------------------------------------- */
  {
    const { context, page } = await openPage(browser, { width: 1280, height: 900 }, { label: 'arrastrar' })
    const fileBytes = await readFile(fx('hoja.png'))
    const dataTransfer = await page.evaluateHandle((bytes) => {
      const transfer = new DataTransfer()
      const file = new File([new Uint8Array(bytes)], 'hoja-arrastrada.png', { type: 'image/png' })
      transfer.items.add(file)
      return transfer
    }, [...fileBytes])
    await page.locator('.app').dispatchEvent('dragenter', { dataTransfer })
    await page.locator('.app').dispatchEvent('dragover', { dataTransfer })
    await page.locator('.drop-overlay').waitFor({ state: 'visible' })
    check(true, 'Arrastrar archivos muestra la zona de soltar')
    await page.locator('.app').dispatchEvent('drop', { dataTransfer })
    await waitForCta(page, 'Suavizar 1 imagen')
    check((await page.locator('.image-card').count()) === 1, 'Soltar archivos añade la imagen al lote')
    check((await page.locator('.image-card__name').innerText()) === 'hoja-arrastrada.png', 'La imagen soltada conserva su nombre')
    await context.close()
  }
} catch (error) {
  summary.errors.push(error instanceof Error ? error.stack ?? error.message : String(error))
  console.error('\n' + (error instanceof Error ? error.stack : error))
} finally {
  await browser.close()
}

if (diagnostics.length > 0) {
  summary.errors.push(...diagnostics.map((entry) => `Diagnóstico del navegador: ${entry}`))
  console.error('\nDiagnósticos del navegador:')
  for (const entry of diagnostics) console.error(' - ' + entry)
} else {
  console.log('\nSin errores de consola, excepciones ni solicitudes fallidas.')
}

summary.passed = summary.errors.length === 0
await writeFile(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2), 'utf8')
console.log(`\nComprobaciones superadas: ${summary.checks.length}/${checkCount}`)
process.exitCode = summary.errors.length > 0 ? 1 : 0
