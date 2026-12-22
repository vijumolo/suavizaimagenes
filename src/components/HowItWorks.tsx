const STEPS = [
  {
    number: '01',
    title: 'Sube tus fotos',
    text: 'Arrástralas o elígelas desde tu dispositivo. Puedes trabajar con una o hasta 30 imágenes a la vez.',
  },
  {
    number: '02',
    title: 'Ajusta a tu medida',
    text: 'Elige escala o medidas, formato de salida y el nivel de enfoque. El suavizado de alta calidad va siempre incluido.',
  },
  {
    number: '03',
    title: 'Compara y descarga',
    text: 'Revisa cada resultado frente al original con zoom, descarga una imagen o llévate todo el lote en un ZIP.',
  },
]

export function HowItWorks() {
  return (
    <section className="how" id="como-funciona" aria-labelledby="how-title">
      <div className="how__head">
        <p className="eyebrow">Así de simple</p>
        <h2 id="how-title">Tres pasos, cero fricción.</h2>
      </div>
      <ol className="steps">
        {STEPS.map((step) => (
          <li className="step" key={step.number}>
            <span className="step__number" aria-hidden="true">
              {step.number}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
