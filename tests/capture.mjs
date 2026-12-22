import { chromium } from 'playwright-core'
import { copyFile, cp, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const CHROME =
  process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtures = path.join(root, 'tests', 'fixtures')
const examples = path.join(root, 'ejemplos')
const distHtml = path.join(root, 'dist', 'index.html')
const entrega = path.join(root, 'entrega')
const captures = path.join(entrega, 'capturas')
const appUrl = pathToFileURL(distHtml).href
const fx = (name) => path.join(fixtures, name)

await rm(captures, { recursive: true, force: true })
await mkdir(captures, { recursive: true })
await copyFile(distHtml, path.join(entrega, 'Marea.html'))
await cp(examples, path.join(entrega, 'ejemplos'), { recursive: true, force: true })

async function prepareImages(page) {
  const before = await page.evaluate(() => {
    const html = document.documentElement
    const prior = html.style.scrollBehavior
    html.style.scrollBehavior = 'auto'
    return prior
  })
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const viewport = await page.evaluate(() => window.innerHeight)
  for (let y = 0; y < height; y += Math.max(260, Math.floor(viewport * 0.75))) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(55)
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(80)
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map(async (image) => {
        try {
          await image.decode()
        } catch {
          // Los archivos corruptos de prueba no se decodifican.
        }
      }),
    )
  })
  await page.waitForTimeout(100)
  await page.evaluate((prior) => {
    window.scrollTo(0, 0)
    document.documentElement.style.scrollBehavior = prior
  }, before)
  await page.waitForTimeout(40)
}

async function dismissToasts(page) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const remaining = page.locator('.toast__close')
    if ((await remaining.count()) === 0) break
    await remaining.first().click()
    await page.waitForTimeout(70)
  }
  await page.waitForFunction(() => document.querySelectorAll('.toast').length === 0)
}

async function shot(page, name, fullPage = true) {
  if (fullPage) await prepareImages(page)
  await page.screenshot({
    path: path.join(captures, name),
    fullPage,
    animations: 'disabled',
  })
  console.log(`Captura guardada: entrega/capturas/${name}`)
}

async function waitForFinished(page) {
  await page.waitForFunction(
    () => {
      const lead = document.querySelector('.results-bar__lead strong')
      const cta = document.querySelector('.btn--cta')
      return (
        lead?.textContent?.trim() === 'Lote listo' &&
        cta?.textContent?.replace(/\s+/g, ' ').trim() === 'Resultados listos'
      )
    },
    { timeout: 90000 },
  )
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true })

try {
  // Escritorio.
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    locale: 'es-ES',
    acceptDownloads: true,
  })
  const page = await desktop.newPage()
  await page.goto(appUrl, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await shot(page, '01-inicio-escritorio.png')

  await page.locator('input[type=file]').setInputFiles([
    fx('atardecer.jpg'),
    fx('hoja.png'),
    fx('calma.png'),
  ])
  await page.locator('.btn--cta').waitFor({ state: 'visible' })
  await page.waitForFunction(() => {
    const button = document.querySelector('.btn--cta')
    return (
      !button?.hasAttribute('disabled') &&
      button?.textContent?.replace(/\s+/g, ' ').trim() === 'Suavizar 3 imágenes'
    )
  })
  await shot(page, '02-lote-escritorio.png')

  await page.locator('.btn--cta').click()
  await waitForFinished(page)
  await dismissToasts(page)
  await shot(page, '03-resultados-escritorio.png')
  await shot(page, '03b-resultados-escritorio-vista.png', false)

  await page.locator('.image-card').first().getByRole('button', { name: 'Comparar', exact: true }).click()
  await page.locator('dialog.compare-dialog').waitFor({ state: 'visible' })
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('.compare-image')]
    return images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0)
  })
  await page.waitForTimeout(180)
  await shot(page, '04-comparador-escritorio.png', false)
  await desktop.close()

  // Móvil a 390 px.
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'es-ES',
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  })
  const phone = await mobile.newPage()
  await phone.goto(appUrl, { waitUntil: 'load' })
  await phone.evaluate(() => document.fonts.ready)
  await shot(phone, '05-inicio-movil.png')

  await phone.locator('input[type=file]').setInputFiles([
    fx('atardecer.jpg'),
    fx('hoja.png'),
    fx('calma.png'),
  ])
  await phone.locator('.btn--cta').waitFor({ state: 'visible' })
  await phone.waitForFunction(() => {
    const button = document.querySelector('.btn--cta')
    return (
      !button?.hasAttribute('disabled') &&
      button?.textContent?.replace(/\s+/g, ' ').trim() === 'Suavizar 3 imágenes'
    )
  })
  await phone.locator('.btn--cta').click()
  await waitForFinished(phone)
  await dismissToasts(phone)
  await shot(phone, '06-resultados-movil.png')

  await phone.evaluate(() => {
    const html = document.documentElement
    html.style.scrollBehavior = 'auto'
    const gallery = document.querySelector('.gallery-panel')
    const top = gallery.getBoundingClientRect().top + window.scrollY - 14
    window.scrollTo(0, top)
  })
  await phone.waitForTimeout(150)
  await shot(phone, '07-vista-resultados-movil.png', false)

  await phone.locator('.image-card').first().getByRole('button', { name: 'Comparar', exact: true }).click()
  await phone.locator('dialog.compare-dialog').waitFor({ state: 'visible' })
  await phone.waitForFunction(() => {
    const images = [...document.querySelectorAll('.compare-image')]
    return images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0)
  })
  await phone.waitForTimeout(180)
  await shot(phone, '08-comparador-movil.png', false)
  await mobile.close()

  await writeFile(
    path.join(entrega, 'LEEME.txt'),
    [
      'MAREA — Estudio de imagen local',
      '',
      '1. Abre Marea.html en un navegador moderno (Chrome, Edge, Firefox o Safari).',
      '2. Arrastra una o varias imágenes o pulsa «Elegir imágenes».',
      '3. Ajusta el tamaño, el enfoque y el formato. Pulsa el botón principal.',
      '4. Compara antes y después y descarga cada imagen o todo el lote en ZIP.',
      '',
      'La app funciona sin conexión y no sube tus imágenes a ningún servidor.',
      'Las imágenes de ejemplo están en la carpeta ejemplos/.',
      '',
    ].join('\r\n'),
    'utf8',
  )
  console.log('Entrega preparada en: ' + entrega)
} finally {
  await browser.close()
}
