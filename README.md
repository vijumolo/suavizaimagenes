# Marea — suaviza el tamaño, conserva el detalle

[![Desplegar en GitHub Pages](https://github.com/vijumolo/suavizaimagenes/actions/workflows/deploy.yml/badge.svg)](https://github.com/vijumolo/suavizaimagenes/actions/workflows/deploy.yml)

**Marea** es una app web responsiva para subir una o varias imágenes y reescalarlas con un suavizado de alta calidad y un enfoque controlable. Incluye comparación antes/después con zoom y descarga individual o de todo el lote en ZIP.

Todo ocurre en el navegador: no hay backend, cuentas, analítica ni subidas de imágenes a un servidor.

**Demo en vivo:** https://vijumolo.github.io/suavizaimagenes/  
**Repositorio:** https://github.com/vijumolo/suavizaimagenes

![Vista de resultados de Marea en escritorio](entrega/capturas/03-resultados-escritorio.png)

## Abrir la app ahora

- **En línea:** [vijumolo.github.io/suavizaimagenes](https://vijumolo.github.io/suavizaimagenes/).
- **Versión lista para usar:** [entrega/Marea.html](entrega/Marea.html). Es un único archivo HTML autocontenido (JavaScript, CSS y fuentes incluidos). Ábrelo con doble clic en un navegador moderno; funciona sin conexión.
- **Capturas de la interfaz:** [entrega/capturas](entrega/capturas).
- **Imágenes de ejemplo:** [entrega/ejemplos](entrega/ejemplos).
- **Instrucciones breves:** [entrega/LEEME.txt](entrega/LEEME.txt).

La versión de un solo archivo también se puede publicar en cualquier alojamiento estático (Netlify, Vercel, GitHub Pages, un servidor propio…). No necesita configuración especial.

## Qué incluye

- **Carga múltiple:** arrastrar y soltar en cualquier parte de la página, o selector de archivos. Hasta **30 imágenes** por lote y **50 MB** por archivo.
- **Orientación correcta:** se respeta la orientación EXIF de las fotos de móvil antes de reescalar y el resultado se guarda ya enderezado.
- **Formatos de entrada:** JPG, PNG, WebP, AVIF y GIF. Un GIF solo conserva su animación si no se modifica; si se reescala o cambia de formato se usa su primer fotograma.
- **Tres modos de tamaño:**
  - Porcentaje proporcional (5–200 %), con accesos rápidos del 25, 50, 75 y 100 %.
  - Medidas máximas en píxeles, con proporción bloqueada o desbloqueada.
  - Tamaño original.
- **Calidad de imagen:** remuestreo progresivo de alta calidad, enfoque ajustable de 0 a 100 y vista previa del tamaño de salida antes de procesar.
- **Formatos de salida:** Automático (conserva el formato cuando es posible), JPG, PNG, WebP y AVIF si el navegador puede exportarlo. Calidad de codificación ajustable del 50 al 100 % en formatos con pérdida.
- **Comparador antes/después:** divisor arrastrable, control deslizante accesible y zoom Ajustar / 100 % / 200 %. En el zoom se puede arrastrar la imagen para desplazarse.
- **Descargas:** una imagen cada vez o todo el lote en un ZIP (`marea-resultados-AAAA-MM-DD.zip`), con nombres únicos para evitar colisiones.
- **Lote gestionable:** añadir más imágenes, quitar una, vaciar, restablecer ajustes y volver a aplicar cambios pendientes sin descargar resultados desactualizados.
- **Diseño responsive:** probado de 320 a 1920 px de ancho, con layout específico para escritorio, tableta y móvil.
- **Privacidad local:** las imágenes nunca se envían por red; las URL temporales se liberan al quitar imágenes o cerrar la app.

## Cómo se cuida la calidad y la nitidez

1. **Reducción progresiva:** cuando la reducción es fuerte (2× o más), se hacen pasos intermedios de aproximadamente la mitad de tamaño antes del paso final. Así se evita el aliasing típico de reducir de golpe.
2. **Interpolación de alta calidad:** cada paso usa `imageSmoothingQuality = 'high'` y el último dibujo se hace a las dimensiones finales exactas.
3. **Enfoque suave (unsharp mask):** después del remuestreo se aplica una máscara de enfoque 3×3 en los canales de color, sin tocar el canal alfa. El control «Enfoque» regula su intensidad; el valor inicial es 32 sobre 100.
4. **Sin pérdida cuando no hay cambios:** si eliges tamaño original, enfoque 0 y formato Automático, se devuelve el archivo original byte a byte, sin recomprimirlo.
5. **Transparencia:** PNG y WebP conservan el canal alfa. Al exportar JPG, un fondo transparente se compone sobre blanco.
6. **Ampliar no inventa detalle:** el enfoque resalta la información existente. La interfaz lo indica de forma explícita para no prometer reconstrucción de detalle que la imagen no tiene.

### Límites y comportamiento de formatos

| Concepto | Límite / comportamiento |
| --- | --- |
| Imágenes por lote | 30 |
| Peso por archivo | 50 MB |
| Entrada | Hasta 80 MP y 20 000 px por lado |
| Salida | Hasta 36 MP y 10 000 px por lado |
| GIF | Se procesa el primer fotograma si cambia el tamaño o el formato |
| AVIF | Se acepta como entrada si el navegador lo decodifica. La exportación AVIF se activa solo si `canvas.toBlob('image/avif')` funciona; si no, Automático usa WebP |
| PNG | Exportación sin pérdida; no se muestra control de calidad con pérdida |

## Uso en tres pasos

1. **Sube:** pulsa «Elegir imágenes», arrastra archivos o suéltalos en cualquier parte de la página.
2. **Ajusta:** elige porcentaje o medidas, formato y enfoque. La tarjeta de cada imagen muestra las dimensiones previstas. Pulsa **Suavizar**.
3. **Revisa y descarga:** abre **Comparar** para revisar el antes/después con zoom y descarga una imagen o el ZIP completo.

Si cambias cualquier ajuste después de procesar, la app marca los resultados como anteriores, bloquea descargas desactualizadas y te pide pulsar **Aplicar cambios**.

## Desarrollo

Requisitos: Node.js 22 o superior (probado con Node 24) y pnpm. Para las pruebas de salida, Python con Pillow y NumPy.

```bash
pnpm install
pnpm dev       # servidor de desarrollo con recarga en caliente
pnpm build     # comprueba tipos y genera dist/index.html autocontenido
pnpm preview   # sirve la compilación de producción
```

### Pruebas

```bash
pnpm test                       # 14 pruebas unitarias (Vitest)
pnpm build
pnpm test:e2e                   # Más de 100 comprobaciones en Chrome real (Playwright)
python tests/verify_outputs.py  # verificación de píxeles, formatos y ZIP
python tests/make_fixtures.py   # regenera los archivos de prueba y ejemplos
pnpm capture                    # regenera capturas y entrega autocontenida
```

- `pnpm test:e2e` usa por defecto Chrome instalado en Windows; en otra ruta u otro sistema se puede indicar con la variable `CHROME_PATH`.
- Las pruebas de navegador abren `dist/index.html` directamente con `file://`, por lo que también validan que la app funcione sin servidor.
- La prueba de salida analiza el JPG principal frente a una referencia LANCZOS: en el ejemplo del atardecer se obtuvieron **38,85 dB PSNR** y una energía de bordes **×1,25** con los ajustes iniciales (75 %, enfoque 32, JPG 92). Son métricas del archivo de ejemplo, no una garantía universal.
- El ZIP se comprueba con JSZip en las pruebas y con `zipfile` de Python; los PNG/WebP con transparencia se validan con sus canales alfa.

### Estructura

```text
marea-imagen/
├─ .github/workflows/deploy.yml ← pruebas, build y despliegue en Pages
├─ entrega/
│  ├─ Marea.html              ← app completa en un solo archivo
│  ├─ LEEME.txt
│  ├─ capturas/               ← capturas de escritorio y móvil
│  └─ ejemplos/               ← imágenes de muestra
├─ src/
│  ├─ App.tsx                 ← estado del lote, procesamiento y descargas
│  ├─ styles.css              ← sistema visual y responsive
│  ├─ components/             ← interfaz, comparador, panel de ajustes…
│  └─ lib/
│     ├─ imageProcessor.ts    ← carga, reescalado, enfoque y codificación
│     ├─ format.ts            ← formatos, nombres, métricas y validaciones
│     ├─ types.ts             ← tipos, ajustes iniciales y límites
│     └─ imageProcessor.test.ts
├─ tests/
│  ├─ e2e.mjs                 ← flujo completo en Chrome real
│  ├─ verify_outputs.py       ← validación de archivos descargados
│  ├─ capture.mjs             ← capturas y empaquetado de entrega
│  ├─ make_fixtures.py        ← generación de ejemplos y archivos de prueba
│  └─ fixtures/
├─ ejemplos/
├─ index.html
├─ package.json
└─ vite.config.ts
```

La app usa React 19, Vite 8, TypeScript 5.9, JSZip y `lucide-react`. Las fuentes Instrument Serif y Manrope se empaquetan localmente con `@fontsource`; no se carga ningún recurso remoto en tiempo de ejecución.

## Publicación automática en GitHub Pages

Cada push a la rama `main` ejecuta [.github/workflows/deploy.yml](.github/workflows/deploy.yml):

1. Instala las dependencias con la versión de pnpm fijada en `packageManager`.
2. Ejecuta las pruebas unitarias con `pnpm test`.
3. Construye la app autocontenida con `pnpm build` y publica `dist/` como artefacto de GitHub Pages.
4. Despliega el artefacto en [vijumolo.github.io/suavizaimagenes](https://vijumolo.github.io/suavizaimagenes/).

El flujo se puede lanzar también manualmente desde la pestaña **Actions** (`workflow_dispatch`). La carpeta `entrega/` se mantiene en el repositorio como copia descargable y offline de la app.

## Accesibilidad y detalles de interfaz

- Etiquetas asociadas a todos los campos, `aria-pressed` en opciones, `aria-valuetext` en deslizadores y regiones de estado para avisos.
- El comparador es un diálogo modal nativo con cierre por `Esc`, foco atrapado y devolución del foco al cerrar.
- Estilos de foco visibles, contraste cuidado y respeto por `prefers-reduced-motion`.
- El arrastre no es la única vía: todas las acciones tienen botones equivalentes.
- El diseño no depende de una resolución concreta; se han auditado 320, 360, 390, 768, 820, 1024, 1180, 1440 y 1920 px sin desbordamiento horizontal.

## Privacidad

Las imágenes se leen con `File` / `Blob`, se procesan en lienzos del propio navegador y se descargan como `Blob`. No hay llamadas a servicios externos, ni cookies, ni almacenamiento de usuario. Al vaciar el lote o cerrar la pestaña se liberan las URL de objeto y los datos asociados.
