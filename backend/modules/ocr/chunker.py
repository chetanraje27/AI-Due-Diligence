"""
Semantic Chunker — splits documents into meaningful segments.
Each chunk carries full metadata for traceability.
"""
import re
import hashlib
from typing import Optional


def chunk_document(
    full_text: str,
    pages: list[dict],
    document_id: str,
    filename: str,
    max_chunk: int = 1200,
    overlap: int = 150,
) -> list[dict]:
    """
    Split text into chunks with metadata.
    Strategy: section headings → paragraphs → sentence split with overlap.
    """
    if not full_text.strip():
        return []

    page_map = _build_page_map(pages)
    sections = _split_sections(full_text)
    chunks = []
    idx = 0

    for section in sections:
        if not section.strip():
            continue

        if len(section) <= max_chunk:
            pg = _find_page(full_text, section, page_map)
            chunks.append(_mk_chunk(section, document_id, filename, pg, idx))
            idx += 1
        else:
            # Split by paragraphs
            paras = [p.strip() for p in section.split("\n\n") if p.strip()]
            buf = ""
            for para in paras:
                if len(buf) + len(para) + 2 <= max_chunk:
                    buf = f"{buf}\n\n{para}" if buf else para
                else:
                    if buf:
                        pg = _find_page(full_text, buf[:80], page_map)
                        chunks.append(_mk_chunk(buf, document_id, filename, pg, idx))
                        idx += 1
                    if len(para) <= max_chunk:
                        buf = para
                    else:
                        for sc in _sent_split(para, max_chunk, overlap):
                            pg = _find_page(full_text, sc[:80], page_map)
                            chunks.append(_mk_chunk(sc, document_id, filename, pg, idx))
                            idx += 1
                        buf = ""
            if buf.strip():
                pg = _find_page(full_text, buf[:80], page_map)
                chunks.append(_mk_chunk(buf, document_id, filename, pg, idx))
                idx += 1

    return chunks


def _split_sections(text: str) -> list[str]:
    pat = r'\n(?=[A-Z][A-Z\s]{3,}\n|(?:\d+\.)+\s+[A-Z]|#{1,3}\s|={3,}|-{3,})'
    parts = re.split(pat, text)
    return [p.strip() for p in parts if p.strip()]


def _sent_split(text: str, max_size: int, overlap: int) -> list[str]:
    sents = re.split(r'(?<=[.!?;])\s+', text)
    chunks, buf = [], ""
    for s in sents:
        if len(buf) + len(s) + 1 <= max_size:
            buf = f"{buf} {s}" if buf else s
        else:
            if buf:
                chunks.append(buf)
            tail = buf[-overlap:] if len(buf) > overlap else buf
            buf = f"{tail} {s}" if tail else s
    if buf.strip():
        chunks.append(buf)
    return chunks


def _build_page_map(pages: list[dict]) -> list[tuple]:
    offsets = []
    pos = 0
    for p in pages:
        offsets.append((pos, p["page_num"]))
        pos += len(p["text"]) + 2
    return offsets


def _find_page(full: str, fragment: str, page_map: list[tuple]) -> int:
    pos = full.find(fragment[:60]) if fragment else 0
    if pos < 0:
        return 1
    for i in range(len(page_map) - 1, -1, -1):
        if pos >= page_map[i][0]:
            return page_map[i][1]
    return 1


def _mk_chunk(text: str, doc_id: str, filename: str, page: int, idx: int) -> dict:
    cid = hashlib.md5(f"{doc_id}:{idx}".encode()).hexdigest()
    return {
        "chunk_id": cid,
        "text": text.strip(),
        "metadata": {
            "document_id": doc_id,
            "filename": filename,
            "page_number": page,
            "chunk_index": idx,
            "char_count": len(text.strip()),
        },
    }
