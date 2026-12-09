"""Generate private synthetic test inputs for a future evidence workflow; no upload or extraction."""
import io
import os
from pathlib import Path
from PIL import Image, ImageDraw
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from pypdf import PdfReader, PdfWriter

directory = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local/share")) / "TuttiDemo/rebuild/transcript-fixtures"
directory.mkdir(mode=0o700, parents=True, exist_ok=True)
cases = {
    "valid": ["DEMO-SE | Software Engineering | 18.00 / 20"],
    "decimal": ["DEMO-SE | Software Engineering | 17.75 / 20"],
    "missing-subject": ["DEMO-MA | Algebra | 18.00 / 20"],
    "duplicate-name": ["DEMO-A | Seminar | 16 / 20", "DEMO-B | Seminar | 19 / 20"],
    "ambiguous": ["Seminar | 18 / 20"],
    "below-threshold": ["DEMO-SE | Software Engineering | 14 / 20"],
    "declared-mismatch": ["DEMO-SE | Software Engineering | 16 / 20"],
    "unreadable-grade": ["DEMO-SE | Software Engineering | pending"],
    "locked": ["DEMO-SE | Software Engineering | 19 / 20"],
    "scan": ["DEMO-SE | Software Engineering | 17 / 20"],
}
for case, rows in cases.items():
    buffer = io.BytesIO()
    pdf = Canvas(buffer, pagesize=(595,842), invariant=True)
    lines = ["Synthetic academic record", "Fictional student | QA fixture", *rows]
    if case == "scan":
        page = Image.new("RGB",(595,842),"white")
        draw = ImageDraw.Draw(page)
        for i,line in enumerate(lines):
            draw.text((48,64+i*42),line,fill="black")
        pdf.drawImage(ImageReader(page),0,0,595,842)
    else:
        for i,line in enumerate(lines):
            pdf.setFont("Helvetica-Bold" if i == 0 else "Helvetica",20 if i == 0 else 13)
            pdf.drawString(48,778-i*42,line)
    pdf.showPage()
    pdf.save()
    target = directory / (case + ".pdf")
    if case == "locked":
        writer = PdfWriter(clone_from=PdfReader(buffer))
        writer.encrypt("synthetic-fixture")
        writer.write(target)
    else:
        target.write_bytes(buffer.getvalue())
(directory/"truncated.pdf").write_bytes(b"%PDF-1.4\n")
(directory/"unsupported.txt").write_text("Synthetic unsupported format")
print("Generated 10 PDF scenarios and two invalid inputs.")
