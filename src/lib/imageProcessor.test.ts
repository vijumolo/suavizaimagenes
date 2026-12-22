import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatDimensions,
  getSizeChange,
  pluralize,
  resolveOutputFormat,
  sanitizeBaseName,
  uniqueFilename,
  validateInputFile,
  buildOutputFilename,
} from './format'
import { getTargetSize, validateTargetSize } from './imageProcessor'
import { DEFAULT_SETTINGS, type Settings } from './types'

function withSettings(overrides: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...overrides }
}

describe('getTargetSize', () => {
  it('aplica el porcentaje y redondea cada lado', () => {
    expect(getTargetSize(4000, 3000, withSettings({ percent: 75 }))).toEqual({
      width: 3000,
      height: 2250,
    })
    expect(getTargetSize(1920, 1080, withSettings({ percent: 33 }))).toEqual({
      width: 634,
      height: 356,
    })
  })

  it('conserva las dimensiones originales en modo original', () => {
    expect(
      getTargetSize(1920, 1080, withSettings({ sizeMode: 'original', percent: 5 })),
    ).toEqual({ width: 1920, height: 1080 })
  })

  it('admite reducción y ampliación por porcentaje', () => {
    expect(getTargetSize(1200, 800, withSettings({ percent: 150 }))).toEqual({
      width: 1800,
      height: 1200,
    })
    expect(getTargetSize(1200, 800, withSettings({ percent: 5 }))).toEqual({
      width: 60,
      height: 40,
    })
  })

  it('en modo medidas encaja cada imagen sin deformarla', () => {
    const settings = withSettings({
      sizeMode: 'dimensions',
      width: 800,
      height: 800,
      lockAspect: true,
    })
    expect(getTargetSize(4000, 3000, settings)).toEqual({ width: 800, height: 600 })
    expect(getTargetSize(3000, 4000, settings)).toEqual({ width: 600, height: 800 })
    expect(getTargetSize(2000, 1000, settings)).toEqual({ width: 800, height: 400 })
  })

  it('en modo medidas permite dimensiones exactas si se desbloquea la proporción', () => {
    const settings = withSettings({
      sizeMode: 'dimensions',
      width: 640,
      height: 640,
      lockAspect: false,
    })
    expect(getTargetSize(4000, 3000, settings)).toEqual({ width: 640, height: 640 })
  })

  it('usa el lado original cuando la otra medida está vacía', () => {
    const settings = withSettings({
      sizeMode: 'dimensions',
      width: 800,
      height: '',
      lockAspect: true,
    })
    expect(getTargetSize(1600, 1200, settings)).toEqual({ width: 800, height: 600 })
  })

  it('rechaza resultados por encima de los límites', () => {
    expect(() => validateTargetSize(10001, 10)).toThrow(/10.000 px/)
    expect(() => validateTargetSize(8000, 8000)).toThrow(/36 megapíxeles/)
    expect(() => getTargetSize(6000, 6000, withSettings({ percent: 200 }))).toThrow(
      /máximo/,
    )
  })
})

describe('format helpers', () => {
  it('formatea bytes en unidades legibles', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(29 * 1024)).toBe('29 KB')
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2,5 MB')
    expect(formatBytes(12 * 1024 * 1024)).toBe('12 MB')
  })

  it('calcula el cambio de peso', () => {
    expect(getSizeChange(4_000_000, 1_000_000)).toMatchObject({
      kind: 'down',
      percent: 75,
      short: '−75 %',
    })
    expect(getSizeChange(1_000_000, 1_240_000)).toMatchObject({
      kind: 'up',
      percent: 24,
      short: '+24 %',
    })
    expect(getSizeChange(1_000_000, 1_002_000).kind).toBe('same')
  })

  it('formatea dimensiones y plurales en español', () => {
    expect(formatDimensions(1920, 1080)).toBe('1920 × 1080 px')
    expect(pluralize(1, 'imagen', 'imágenes')).toBe('1 imagen')
    expect(pluralize(3, 'imagen', 'imágenes')).toBe('3 imágenes')
  })

  it('limpia nombres y genera nombres únicos', () => {
    expect(sanitizeBaseName('  foto: playa / 01.JPG ')).toBe('foto- playa - 01')
    expect(sanitizeBaseName('...')).toBe('imagen')
    expect(buildOutputFilename('Mis vacaciones.JPG', 'jpeg')).toBe(
      'Mis vacaciones_suave.jpg',
    )

    const used = new Set<string>()
    expect(uniqueFilename('foto_suave.jpg', used)).toBe('foto_suave.jpg')
    expect(uniqueFilename('foto_suave.jpg', used)).toBe('foto_suave-2.jpg')
    expect(uniqueFilename('FOTO_SUAVE.JPG', used)).toBe('FOTO_SUAVE-3.jpg')
  })

  it('valida formato y peso de entrada', () => {
    expect(validateInputFile({ name: 'foto.png', type: 'image/png', size: 4000 })).toBeNull()
    expect(
      validateInputFile({ name: 'foto.heic', type: 'image/heic', size: 4000 }),
    ).toMatch(/Formato no compatible/)
    expect(validateInputFile({ name: 'foto.jpg', type: 'image/jpeg', size: 0 })).toMatch(
      /vacío/,
    )
    expect(
      validateInputFile({ name: 'grande.jpg', type: 'image/jpeg', size: 51 * 1024 * 1024 }),
    ).toMatch(/50 MB/)
  })
})

describe('resolveOutputFormat', () => {
  it('mantiene el formato original en modo automático', () => {
    expect(resolveOutputFormat('image/jpeg', 'foto.jpg', 'auto', true)).toBe('jpeg')
    expect(resolveOutputFormat('image/png', 'foto.png', 'auto', true)).toBe('png')
    expect(resolveOutputFormat('image/webp', 'foto.webp', 'auto', true)).toBe('webp')
    expect(resolveOutputFormat('image/avif', 'foto.avif', 'auto', true)).toBe('avif')
    expect(resolveOutputFormat('image/gif', 'foto.gif', 'auto', true)).toBe('png')
  })

  it('respeta la elección explícita y avisa si AVIF no está disponible', () => {
    expect(resolveOutputFormat('image/png', 'foto.png', 'webp', false)).toBe('webp')
    expect(resolveOutputFormat('image/jpeg', 'foto.jpg', 'avif', true)).toBe('avif')
    expect(() => resolveOutputFormat('image/jpeg', 'foto.jpg', 'avif', false)).toThrow(
      /AVIF/,
    )
  })
})
