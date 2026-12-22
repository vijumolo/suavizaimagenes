import { ShieldCheck } from 'lucide-react'
import { Brand } from './Logo'

export function Header() {
  return (
    <header className="site-header" id="inicio">
      <div className="container header__inner">
        <Brand />
        <nav className="header__nav" aria-label="Navegación principal">
          <span className="privacy-pill" title="Tus imágenes se procesan en este dispositivo">
            <ShieldCheck size={16} aria-hidden="true" />
            <span className="privacy-pill__full">100 % local</span>
            <span className="privacy-pill__short">Local</span>
          </span>
          <a className="header__link" href="#como-funciona">
            Cómo funciona
          </a>
        </nav>
      </div>
    </header>
  )
}
