#!/usr/bin/env python3
"""Syntetyczne pliki testowe Patrona (fikcyjne dane).

python make_fixtures.py                        -> fixtures/umowa.docx, fixtures/umowa.pdf (z warstwa tekstu),
                                                  fixtures/skan.pdf, fixtures/skan-strona1.png
python make_fixtures.py docx OUT.docx IN.txt   -> docx z pliku tekstowego (akapit = niepusta linia)
"""
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
OUT = HERE / "fixtures"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

PAGE1 = [
    "UMOWA NAJMU LOKALU UŻYTKOWEGO nr 7/2026",
    "zawarta 1 marca 2026 r. w Poznaniu pomiędzy:",
    "Janem Testowym, zwanym dalej Wynajmującym,",
    "a Przykładową Spółką sp. z o.o., zwaną dalej Najemcą.",
    "§ 1. Przedmiotem najmu jest lokal przy ul. Fikcyjnej 1.",
    "§ 2. Czynsz wynosi 4 200 zł miesięcznie.",
    "Czynsz jest płatny do 10. dnia każdego miesiąca.",
]
PAGE2 = [
    "§ 3. Okres wypowiedzenia umowy wynosi 3 miesiące.",
    "§ 4. Najemca wpłaca kaucję w wysokości 8 400 zł.",
    "§ 5. Spory rozstrzyga sąd właściwy dla Wynajmującego.",
    "Wynajmujący: Jan Testowy",
    "Najemca: Przykładowa Spółka sp. z o.o.",
]

CT = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      '<Default Extension="xml" ContentType="application/xml"/>'
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
      '</Types>')
RELS = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        '</Relationships>')


def make_docx(path: Path, paragraphs: list[str]) -> None:
    body = "".join(f'<w:p><w:r><w:t xml:space="preserve">{escape(p)}</w:t></w:r></w:p>' for p in paragraphs)
    doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
           f'<w:body>{body}</w:body></w:document>')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CT)
        z.writestr("_rels/.rels", RELS)
        z.writestr("word/document.xml", doc)


def render_page(lines: list[str]):
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("L", (1240, 1754), 255)  # A4 w 150 dpi
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 28)
    for i, line in enumerate(lines):
        draw.text((110, 150 + i * 70), line, fill=0, font=font)
    return img


def main() -> None:
    if len(sys.argv) == 4 and sys.argv[1] == "docx":
        lines = [l for l in Path(sys.argv[3]).read_text(encoding="utf-8").splitlines() if l.strip()]
        make_docx(Path(sys.argv[2]), lines)
        return
    OUT.mkdir(exist_ok=True)
    make_docx(OUT / "umowa.docx", PAGE1 + PAGE2)
    # PDF z warstwa tekstu - sciezka pdf.js w czacie (read_document).
    with tempfile.TemporaryDirectory() as prof:
        subprocess.run(["soffice", "--headless", f"-env:UserInstallation=file://{prof}",
                        "--convert-to", "pdf", "--outdir", str(OUT), str(OUT / "umowa.docx")],
                       check=True, capture_output=True, timeout=180)
    p1, p2 = render_page(PAGE1), render_page(PAGE2)
    p1.save(OUT / "skan-strona1.png")
    p1.convert("RGB").save(OUT / "skan.pdf", save_all=True, append_images=[p2.convert("RGB")], resolution=150)
    from pypdf import PdfReader
    r = PdfReader(str(OUT / "skan.pdf"))
    chars = sum(len((pg.extract_text() or "").strip()) for pg in r.pages)
    print(f"skan.pdf pages={len(r.pages)} text_chars={chars}")


if __name__ == "__main__":
    main()
