export function PhotoStackArt() {
  return (
    <svg
      className="photo-stack"
      viewBox="0 0 430 230"
      fill="none"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="marea-sky-a" x1="17" y1="126" x2="112" y2="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E58B5B" />
          <stop offset="0.55" stopColor="#EEB276" />
          <stop offset="1" stopColor="#F3D49E" />
        </linearGradient>
        <linearGradient id="marea-sea-b" x1="26" y1="14" x2="119" y2="138" gradientUnits="userSpaceOnUse">
          <stop stopColor="#94B4A4" />
          <stop offset="0.48" stopColor="#4E7B6B" />
          <stop offset="1" stopColor="#254C42" />
        </linearGradient>
        <linearGradient id="marea-clay-c" x1="14" y1="16" x2="113" y2="121" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D7734D" />
          <stop offset="1" stopColor="#B94E32" />
        </linearGradient>
        <clipPath id="marea-clip-a">
          <rect x="9" y="9" width="124" height="124" rx="8" />
        </clipPath>
        <clipPath id="marea-clip-b">
          <rect x="10" y="10" width="130" height="136" rx="8" />
        </clipPath>
        <clipPath id="marea-clip-c">
          <rect x="8" y="8" width="118" height="110" rx="7" />
        </clipPath>
        <filter id="marea-art-shadow" x="-35%" y="-35%" width="170%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#0D1F18" floodOpacity="0.35" />
        </filter>
      </defs>

      <path
        d="M77 184C36 147 36 72 108 45c64-24 177-30 233 14 58 45 60 121 2 156-55 33-198 27-261-31Z"
        fill="#3B6658"
        opacity="0.72"
      />
      <circle cx="400" cy="34" r="4" fill="#E9BE73" />
      <circle cx="384" cy="53" r="2" fill="#E9BE73" opacity="0.65" />
      <path d="M31 36l2.2 5.8L39 44l-5.8 2.2L31 52l-2.2-5.8L23 44l5.8-2.2L31 36Z" fill="#F0D7A4" />
      <path d="M404 124l1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5 1.5-3.8Z" fill="#F0D7A4" opacity="0.8" />
      <circle cx="34" cy="128" r="3" fill="#A8C4B7" opacity="0.6" />

      {/* Postal izquierda: atardecer */}
      <g transform="translate(48 52) rotate(-8 70 88)" filter="url(#marea-art-shadow)">
        <rect width="142" height="174" rx="13" fill="#F7F1E6" />
        <g clipPath="url(#marea-clip-a)">
          <rect x="9" y="9" width="124" height="124" fill="url(#marea-sky-a)" />
          <circle cx="93" cy="50" r="17" fill="#FFF1C6" />
          <path d="M9 111 48 72l29 27 23-19 33 22v31H9Z" fill="#31594D" />
          <path d="M9 119c28-17 53 10 81-4 16-8 30-14 43-7v25H9Z" fill="#628C7A" />
          <path d="M9 130c28-11 53 9 80 1 18-6 32-9 44-4v6H9Z" fill="#91AD9F" opacity="0.72" />
        </g>
        <rect x="14" y="146" width="68" height="7" rx="3.5" fill="#CFC5B3" />
        <rect x="14" y="159" width="43" height="5" rx="2.5" fill="#DDD4C5" />
      </g>

      {/* Postal central: marea */}
      <g transform="translate(156 29) rotate(2 75 96)" filter="url(#marea-art-shadow)">
        <rect width="150" height="192" rx="14" fill="#FBF6ED" />
        <g clipPath="url(#marea-clip-b)">
          <rect x="10" y="10" width="130" height="136" fill="url(#marea-sea-b)" />
          <circle cx="105" cy="42" r="18" fill="#EFC576" />
          <path d="M10 97c24-15 45-15 69-1s45 13 61 0v50H10Z" fill="#2C554A" opacity="0.82" />
          <path d="M10 111c22-14 45-12 65 0s43 13 65-2" stroke="#E9E1D2" strokeWidth="3" strokeLinecap="round" opacity="0.76" />
          <path d="M10 124c24-12 42-10 64 1s44 10 66-3" stroke="#E9E1D2" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
          <path d="M10 135c25-10 43-7 63 2s43 9 67-4" stroke="#E9E1D2" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
        </g>
        <rect x="15" y="158" width="78" height="8" rx="4" fill="#CFC4B1" />
        <rect x="15" y="172" width="48" height="5" rx="2.5" fill="#DDD4C5" />
        <circle cx="127" cy="164" r="7" fill="#E7B96B" />
      </g>

      {/* Postal derecha: hoja y arcilla */}
      <g transform="translate(270 63) rotate(9 65 78)" filter="url(#marea-art-shadow)">
        <rect width="134" height="160" rx="13" fill="#F7F1E6" />
        <g clipPath="url(#marea-clip-c)">
          <rect x="8" y="8" width="118" height="110" fill="url(#marea-clay-c)" />
          <circle cx="96" cy="31" r="15" fill="#F0C577" />
          <path d="M19 118C31 84 49 62 78 45c-4 29-22 57-43 73Z" fill="#F5E6D2" />
          <path d="M59 118c6-26 19-48 38-63-1 25-12 48-22 63Z" fill="#2F584C" />
          <path d="M19 118h98" stroke="#F5E6D2" strokeWidth="3" strokeLinecap="round" />
        </g>
        <rect x="13" y="133" width="62" height="7" rx="3.5" fill="#CFC5B3" />
        <rect x="13" y="146" width="40" height="5" rx="2.5" fill="#DDD4C5" />
      </g>
    </svg>
  )
}
