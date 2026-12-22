import { Check, ImagePlus, LoaderCircle } from 'lucide-react'
import { PhotoStackArt } from './PhotoStackArt'

interface HeroProps {
  onPick: () => void
  isAdding: boolean
}

export function Hero({ onPick, isAdding }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__copy">
        <p className="eyebrow">
          <span className="eyebrow__dot" aria-hidden="true" />
          Estudio de imagen · en tu navegador
        </p>
        <h1 id="hero-title" className="hero__title">
          Suaviza el tamaño.
          <br />
          <em>Conserva el detalle.</em>
        </h1>
        <p className="hero__lead">
          Reduce, amplía o ajusta tus fotos con un suavizado de alta calidad y el
          enfoque justo. Sin cuentas, sin marcas de agua y sin que tus imágenes salgan
          de tu dispositivo.
        </p>
        <ul className="hero__points" aria-label="Ventajas de Marea">
          <li>
            <span className="point-icon" aria-hidden="true">
              <Check size={13} strokeWidth={2.8} />
            </span>
            Hasta 30 imágenes a la vez
          </li>
          <li>
            <span className="point-icon" aria-hidden="true">
              <Check size={13} strokeWidth={2.8} />
            </span>
            Compara antes y después
          </li>
          <li>
            <span className="point-icon" aria-hidden="true">
              <Check size={13} strokeWidth={2.8} />
            </span>
            Descarga una a una o en ZIP
          </li>
        </ul>
      </div>

      <section className="dropzone" aria-labelledby="dropzone-title" aria-busy={isAdding}>
        <div className="dropzone__art" aria-hidden="true">
          <PhotoStackArt />
          <span className="art-chip art-chip--quality">
            <span className="art-chip__dot" />
            Nitidez cuidada
          </span>
          <span className="art-chip art-chip--weight">−68 % peso</span>
        </div>
        <div className="dropzone__copy">
          <p className="eyebrow eyebrow--light">Empieza aquí</p>
          <h2 id="dropzone-title">Deja caer tus imágenes.</h2>
          <p className="dropzone__lead">
            Una o varias a la vez. Las suavizamos aquí mismo, sin subirlas a la nube.
          </p>
          <button
            type="button"
            className="btn btn--accent btn--large"
            onClick={onPick}
            disabled={isAdding}
          >
            {isAdding ? (
              <LoaderCircle size={20} className="spin" aria-hidden="true" />
            ) : (
              <ImagePlus size={20} aria-hidden="true" />
            )}
            {isAdding ? 'Leyendo imágenes…' : 'Elegir imágenes'}
          </button>
          <p className="dropzone__meta">
            o arrastra y suelta · JPG, PNG, WebP, AVIF y GIF
          </p>
        </div>
      </section>
    </section>
  )
}
