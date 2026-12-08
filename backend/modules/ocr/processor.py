"""
OCR Processor — Extracts text from PDF, DOCX, images, Excel, CSV.
Uses PyMuPDF for PDFs, Tesseract for scanned/image docs, python-docx for Word.
"""
import fitz  # PyMuPDF
import os
import shutil
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

# ── Tesseract auto-detection on Windows ───────────────
_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    r"C:\Users\{user}\AppData\Local\Tesseract-OCR\tesseract.exe",
]

def _configure_tesseract():
    """Auto-detect Tesseract binary on Windows and configure pytesseract."""
    try:
        import pytesseract
        # Already on PATH?
        if shutil.which("tesseract"):
            return True
        # Try common Windows install locations
        for p in _TESSERACT_PATHS:
            expanded = p.format(user=os.environ.get("USERNAME", ""))
            if os.path.isfile(expanded):
                pytesseract.pytesseract.tesseract_cmd = expanded
                logger.info(f"Tesseract found at: {expanded}")
                return True
        logger.warning("Tesseract not found on system. Scanned PDF/image OCR will use fitz fallback.")
        return False
    except ImportError:
        logger.warning("pytesseract not installed. Scanned PDF/image OCR will use fitz fallback.")
        return False

_TESSERACT_AVAILABLE = _configure_tesseract()

# Supported extensions
PDF_EXTS = {".pdf"}
IMG_EXTS = {".png", ".jpg", ".jpeg", ".tiff", ".tif", ".bmp", ".webp"}
DOC_EXTS = {".docx"}
SHEET_EXTS = {".xlsx", ".xls", ".csv", ".tsv"}


def extract_text(filepath: str) -> dict:
    """
    Master extractor. Routes to the right method based on file type.
    Returns: {full_text, pages: [{page_num, text, method}], page_count}
    """
    ext = Path(filepath).suffix.lower()

    if ext in PDF_EXTS:
        return _extract_pdf(filepath)
    elif ext in IMG_EXTS:
        return _extract_image(filepath)
    elif ext in DOC_EXTS:
        return _extract_docx(filepath)
    elif ext in SHEET_EXTS:
        return _extract_tabular(filepath, ext)
    else:
        return _extract_plaintext(filepath)


def _extract_pdf(filepath: str) -> dict:
    """Extract from PDF. Auto-detects scanned pages and uses OCR."""
    doc = fitz.open(filepath)
    pages = []

    for i in range(len(doc)):
        page = doc[i]
        text = page.get_text("text").strip()
        method = "text_layer"

        # If less than 50 chars, page is likely scanned — run OCR
        if len(text) < 50:
            try:
                pix = page.get_pixmap(matrix=fitz.Matrix(300/72, 300/72))
                png_bytes = pix.tobytes("png")

                # Try pytesseract first (most reliable)
                if _TESSERACT_AVAILABLE:
                    try:
                        import pytesseract
                        from PIL import Image
                        import io
                        img = Image.open(io.BytesIO(png_bytes))
                        text = pytesseract.image_to_string(img).strip()
                        method = "tesseract"
                    except Exception as te:
                        logger.warning(f"Tesseract failed for page {i+1}: {te}, trying fitz OCR")
                        text, method = _fitz_ocr_fallback(page)
                else:
                    text, method = _fitz_ocr_fallback(page)
            except Exception as e:
                logger.warning(f"OCR failed for page {i+1}: {e}")
                text = f"[OCR FAILED: {str(e)}]"
                method = "failed"

        pages.append({"page_num": i + 1, "text": text, "method": method})

    doc.close()
    full_text = "\n\n".join(p["text"] for p in pages)
    return {"full_text": full_text, "pages": pages, "page_count": len(pages)}


def _fitz_ocr_fallback(page) -> tuple[str, str]:
    """Try fitz built-in OCR on a page. Returns (text, method)."""
    try:
        tp = page.get_textpage_ocr()
        text = page.get_text("text", textpage=tp).strip()
        if text:
            return text, "fitz_ocr"
        return "[No text extracted]", "fitz_ocr_empty"
    except Exception:
        return "[OCR unavailable — install Tesseract for best results]", "no_ocr"


def _extract_image(filepath: str) -> dict:
    """Extract text from an image file using OCR."""
    if _TESSERACT_AVAILABLE:
        try:
            import pytesseract
            from PIL import Image
            img = Image.open(filepath)
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            text = pytesseract.image_to_string(img).strip()
            return {
                "full_text": text,
                "pages": [{"page_num": 1, "text": text, "method": "tesseract"}],
                "page_count": 1,
            }
        except Exception as e:
            logger.warning(f"Tesseract image OCR failed: {e}, trying fitz fallback")

    # Fitz fallback for images
    try:
        doc = fitz.open(filepath)
        page = doc[0]
        try:
            tp = page.get_textpage_ocr(flags=fitz.TEXT_PRESERVE_WHITESPACE)
            text = page.get_text("text", textpage=tp).strip()
            method = "fitz_ocr"
        except Exception:
            text = "[Image OCR requires Tesseract — install via: winget install UB-Mannheim.TesseractOCR]"
            method = "no_ocr"
        doc.close()
        return {
            "full_text": text,
            "pages": [{"page_num": 1, "text": text, "method": method}],
            "page_count": 1,
        }
    except Exception as e:
        return {
            "full_text": f"[Image read error: {e}]",
            "pages": [{"page_num": 1, "text": f"[Error: {e}]", "method": "failed"}],
            "page_count": 1,
        }


def _extract_docx(filepath: str) -> dict:
    """Extract text from Word documents."""
    from docx import Document
    doc = Document(filepath)
    paragraphs = []
    for p in doc.paragraphs:
        if p.text.strip():
            paragraphs.append(p.text.strip())

    # Also extract tables
    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                paragraphs.append(" | ".join(cells))

    full_text = "\n".join(paragraphs)
    return _split_into_virtual_pages(full_text, "python-docx")


def _extract_tabular(filepath: str, ext: str) -> dict:
    """Extract text from spreadsheets and CSVs."""
    import pandas as pd

    try:
        if ext == ".csv":
            df = pd.read_csv(filepath, nrows=2000)
        elif ext == ".tsv":
            df = pd.read_csv(filepath, sep="\t", nrows=2000)
        else:
            df = pd.read_excel(filepath, nrows=2000)

        # Convert to readable text
        text = f"Columns: {', '.join(df.columns)}\n"
        text += f"Rows: {len(df)}\n\n"
        text += df.to_string(index=False, max_rows=200)

        return _split_into_virtual_pages(text, "pandas")
    except Exception as e:
        return {
            "full_text": f"[Failed to read: {e}]",
            "pages": [{"page_num": 1, "text": f"[Error: {e}]", "method": "failed"}],
            "page_count": 1,
        }


def _split_into_virtual_pages(text: str, method: str, lines_per_page: int = 60) -> dict:
    """Split long text into virtual pages (~60 lines each) for better citation precision."""
    lines = text.splitlines()
    if len(lines) <= lines_per_page:
        return {
            "full_text": text,
            "pages": [{"page_num": 1, "text": text, "method": method}],
            "page_count": 1,
        }

    pages = []
    for i in range(0, len(lines), lines_per_page):
        chunk = "\n".join(lines[i:i + lines_per_page])
        if chunk.strip():
            pages.append({"page_num": len(pages) + 1, "text": chunk, "method": method})

    return {
        "full_text": text,
        "pages": pages,
        "page_count": len(pages),
    }


def _extract_plaintext(filepath: str) -> dict:
    """Fallback for text files."""
    try:
        with open(filepath, "r", encoding="utf-8", errors="replace") as f:
            text = f.read()
        return _split_into_virtual_pages(text, "plaintext")
    except Exception as e:
        return {
            "full_text": f"[Read error: {e}]",
            "pages": [],
            "page_count": 0,
        }
