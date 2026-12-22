from __future__ import annotations

import io
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = ROOT / "tests" / "test-results" / "downloads"
FIXTURES = ROOT / "tests" / "fixtures"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)
    print(f"OK  {message}")


def luma(image: Image.Image) -> np.ndarray:
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32) / 255
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def laplacian_energy(image: Image.Image) -> float:
    gray = luma(image)
    laplacian = (
        4 * gray[1:-1, 1:-1]
        - gray[:-2, 1:-1]
        - gray[2:, 1:-1]
        - gray[1:-1, :-2]
        - gray[1:-1, 2:]
    )
    return float(laplacian.var() * 10_000)


def psnr(reference: Image.Image, candidate: Image.Image) -> float:
    a = np.asarray(reference.convert("RGB"), dtype=np.float32)
    b = np.asarray(candidate.convert("RGB"), dtype=np.float32)
    mse = float(np.mean((a - b) ** 2))
    return 99.0 if mse == 0 else float(10 * np.log10((255**2) / mse))


def zip_images(path: Path) -> dict[str, Image.Image]:
    result: dict[str, Image.Image] = {}
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            image = Image.open(io.BytesIO(archive.read(name)))
            image.load()
            copied = image.copy()
            copied.format = image.format
            result[name] = copied
    return result


def main() -> None:
    # 1. Fidelidad y nitidez del JPG principal frente a una referencia LANCZOS.
    result = Image.open(DOWNLOADS / "atardecer_suave.jpg")
    original = Image.open(FIXTURES / "atardecer.jpg")
    reference = original.resize(result.size, Image.Resampling.LANCZOS)
    fidelity = psnr(reference, result)
    sharpness = laplacian_energy(result) / laplacian_energy(reference)
    require(result.format == "JPEG" and result.size == (1800, 1200), "JPG: formato y 1800 × 1200 px")
    require(fidelity >= 35, f"JPG: alta fidelidad frente a LANCZOS ({fidelity:.2f} dB PSNR)")
    require(sharpness >= 1.08, f"JPG: nitidez de bordes conservada y realzada (×{sharpness:.2f})")

    # 2. ZIP principal: dimensiones, formatos y alfa del PNG.
    main_zip = zip_images(DOWNLOADS / "resultados.zip")
    require(
        set(main_zip) == {"atardecer_suave.jpg", "hoja_suave.png", "calma_suave.png"},
        "ZIP principal: nombres y cantidad de resultados",
    )
    require(main_zip["atardecer_suave.jpg"].size == (1800, 1200), "ZIP principal: JPG a 75 %")
    hoja = main_zip["hoja_suave.png"]
    require(hoja.size == (1350, 900) and hoja.mode == "RGBA", "ZIP principal: PNG de hoja con canal alfa")
    alpha_min, alpha_max = hoja.getchannel("A").getextrema()
    require(alpha_min == 0 and alpha_max == 255, "ZIP principal: transparencia conservada (alfa 0–255)")
    require(main_zip["calma_suave.png"].size == (1200, 1500), "ZIP principal: póster a 1200 × 1500 px")

    # 3. ZIP WebP con medidas máximas y proporción bloqueada.
    webp_zip = zip_images(DOWNLOADS / "resultados-webp.zip")
    require(
        set(webp_zip) == {"atardecer_suave.webp", "hoja_suave.webp", "calma_suave.webp"},
        "ZIP WebP: nombres y cantidad de resultados",
    )
    require(all(image.format == "WEBP" for image in webp_zip.values()), "ZIP WebP: todos los archivos son WebP reales")
    require(webp_zip["atardecer_suave.webp"].size == (1200, 800), "ZIP WebP: atardecer ocupa 1200 × 800 px")
    require(webp_zip["hoja_suave.webp"].size == (1200, 800), "ZIP WebP: hoja ocupa 1200 × 800 px")
    require(webp_zip["calma_suave.webp"].size == (640, 800), "ZIP WebP: póster cabe en 1200 × 800 sin deformarse")
    require("A" in webp_zip["hoja_suave.webp"].getbands(), "ZIP WebP: hoja mantiene el canal alfa")

    # 4. Formatos especiales.
    gif_result = Image.open(DOWNLOADS / "formato-gif.bin")
    gif_result.load()
    require(gif_result.format == "PNG" and gif_result.size == (360, 270), "GIF: primer fotograma convertido a PNG de 360 × 270 px")
    webp_result = Image.open(DOWNLOADS / "formato-webp.bin")
    require(webp_result.format == "WEBP" and webp_result.size == (1350, 900), "WebP: formato y tamaño conservados")
    avif_result = Image.open(DOWNLOADS / "formato-avif.bin")
    require(
        avif_result.size == (600, 750) and avif_result.format in {"WEBP", "AVIF"},
        f"AVIF: decodificado y exportado como {avif_result.format} de 600 × 750 px",
    )

    # 5. Ruta sin cambios: bytes idénticos al original.
    require(
        (DOWNLOADS / "sin-cambios-atardecer.jpg").read_bytes() == (FIXTURES / "atardecer.jpg").read_bytes(),
        "Sin cambios: el JPG descargado es idéntico al original",
    )
    unchanged = zip_images(DOWNLOADS / "sin-cambios.zip")
    require(
        unchanged["hoja_suave.png"].size == (1800, 1200),
        "Sin cambios: el PNG del ZIP conserva las dimensiones originales",
    )
    with zipfile.ZipFile(DOWNLOADS / "sin-cambios.zip") as archive:
        require(
            archive.read("hoja_suave.png") == (FIXTURES / "hoja.png").read_bytes()
            and archive.read("atardecer_suave.jpg") == (FIXTURES / "atardecer.jpg").read_bytes(),
            "Sin cambios: ambos archivos del ZIP son idénticos a los originales",
        )

    # 6. Foto de móvil con orientación EXIF 6: se procesa ya enderezada.
    exif_result = Image.open(DOWNLOADS / "rotada_exif_suave.jpg")
    require(
        exif_result.size == (600, 900),
        "EXIF: la foto girada se exporta como 600 × 900 px en orientación correcta",
    )
    require(
        exif_result.getexif().get(274) in (None, 1),
        "EXIF: la orientación queda aplicada en los píxeles y normalizada en el archivo",
    )
    print("\nTodos los archivos exportados son válidos y conservan sus propiedades esperadas.")


if __name__ == "__main__":
    main()
