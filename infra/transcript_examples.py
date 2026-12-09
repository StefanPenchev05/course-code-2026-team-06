"""Regenerate C3 synthetic fixtures with ReportLab, Pillow and pypdf."""
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageDraw
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter

directory = Path(__file__).resolve().parents[1] / "backend/tests/fixtures/transcripts"
directory.mkdir(parents=True, exist_ok=True)
subject = "PEER-001  Linear Algebra I"
cases = {
    "matching-grade": [subject + "  17.50"],
    "mismatching-grade": [subject + "  16.50"],
    "subject-not-found": ["PEER-0010  Advanced Algebra  17.50"],
    "scanned-transcript": [subject + "  17.50"],
    "conflicting-grades": [subject + "  17.50", subject + "  16.50"],
    "decimal-comma": [subject + "  17,50/20"],
    "below-minimum-grade": [subject + "  12.00"],
    "missing-grade": [subject + "  Pending"],
    "password-protected": [subject + "  17.50"],
    "integration": ["TW1  Algorithms  17.50", "TW2  Databases  17.50", "BOOK  Booking  18.75"],
    "browser-template": ["SUBJECTPLACEHOLDER" + " " * 120 + "GRADEPLACEHOLDER"],
}
for case, rows in cases.items():
    buf = BytesIO()
    doc = Canvas(buf, pagesize=(595, 842), invariant=True, pageCompression=0)
    doc.setTitle("Synthetic academic transcript")
    lines = ["Synthetic transcript — demonstration only", "Northbridge School of Sciences",
             "Student: Robin Demo    |    Program: BSc Mathematics",
             "Course record                                     Grade / 20",
             "PEER-002  Research Methods I  18.00", *rows, "PEER-003  Applied Statistics I  16.00"]
    if case == "scanned-transcript":
        im = Image.new("RGB", (595, 842), "white")
        draw = ImageDraw.Draw(im)
        for i, line in enumerate(lines):
            draw.text((40, 58 + i * 36), line.replace("—", "-"), fill="black")
        doc.drawImage(ImageReader(im), 0, 0, 595, 842)
    else:
        for i, line in enumerate(lines):
            doc.setFillColorRGB(0.14, 0.30, 0.23) if i == 0 else doc.setFillColorRGB(0.12, 0.15, 0.15)
            doc.setFont("Helvetica-Bold" if i in (0, 3) else "Helvetica", 17 if i == 0 else 12)
            doc.drawString(40, 780 - i * 36, line)
    doc.showPage()
    doc.save()
    target = directory / (case + ".pdf")
    if case == "password-protected":
        writer = PdfWriter(clone_from=PdfReader(buf))
        writer.encrypt("synthetic-demo")
        writer.write(target)
    else:
        target.write_bytes(buf.getvalue())
# A real 41-page file proves the parser rejects over-budget documents even
# when the first page contains a perfectly readable matching grade.
doc = Canvas(str(directory / "page-limit.pdf"), invariant=True)
for page_number in range(41):
    doc.drawString(40, 780, "Synthetic transcript — demonstration only")
    doc.drawString(40, 740, subject + "  17.50")
    doc.drawString(40, 700, "Page " + str(page_number + 1))
    doc.showPage()
doc.save()
(directory / "invalid-transcript.txt").write_text("Synthetic example without PDF content.\n")
