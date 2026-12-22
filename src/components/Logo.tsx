interface LogoMarkProps {
  size?: number
}

export function LogoMark({ size = 40 }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="44" height="44" rx="14" fill="#2B5347" />
      <path
        d="M7.8 25.2c5.6-8.2 9.8-8.2 15.4 0s9.8 8.2 15.4 0"
        stroke="#F4F0E8"
        strokeWidth="3.7"
        strokeLinecap="round"
      />
      <circle cx="31.2" cy="12.9" r="3.7" fill="#E7B96B" />
    </svg>
  )
}

interface BrandProps {
  compact?: boolean
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <a className={`brand ${compact ? 'brand--compact' : ''}`} href="#inicio" aria-label="Marea, inicio">
      <LogoMark size={compact ? 34 : 40} />
      <span className="brand__word">marea</span>
      {!compact && <span className="brand__tag">estudio de imagen</span>}
    </a>
  )
}
