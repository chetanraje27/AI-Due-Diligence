"""
Vector Store — Pinecone integration with sentence-transformers embeddings.
All operations tracked in the chunks DB table.
Falls back to a local in-memory store if Pinecone is not configured.
"""
import logging
from typing import Optional
from sentence_transformers import SentenceTransformer
from backend.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# Load embedding model (runs locally, free)
_model: Optional[SentenceTransformer] = None


def get_embedder() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer(settings.EMBEDDING_MODEL)
    return _model


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed a batch of texts into vectors."""
    model = get_embedder()
    embeddings = model.encode(texts, show_progress_bar=False, normalize_embeddings=True)
    return embeddings.tolist()


def embed_single(text: str) -> list[float]:
    """Embed a single text."""
    return embed_texts([text])[0]


# ── Pinecone Operations ───────────────────────────────

_index = None
_local_store: dict = {}  # fallback in-memory store


def get_pinecone_index():
    """Get or create the Pinecone index."""
    global _index
    if _index is not None:
        return _index

    if not settings.PINECONE_API_KEY:
        logger.warning("No PINECONE_API_KEY — using local in-memory vector store")
        return None

    try:
        from pinecone import Pinecone, ServerlessSpec
        pc = Pinecone(api_key=settings.PINECONE_API_KEY)

        # Create index if it doesn't exist
        existing = [idx.name for idx in pc.list_indexes()]
        if settings.PINECONE_INDEX not in existing:
            pc.create_index(
                name=settings.PINECONE_INDEX,
                dimension=settings.EMBEDDING_DIM,
                metric="cosine",
                spec=ServerlessSpec(
                    cloud=settings.PINECONE_CLOUD,
                    region=settings.PINECONE_REGION,
                ),
            )

        _index = pc.Index(settings.PINECONE_INDEX)
        return _index
    except Exception as e:
        logger.error(f"Pinecone init failed: {e}. Using local store.")
        return None


def upsert_chunks(project_id: str, chunks: list[dict]) -> int:
    """
    Embed and upsert chunks into Pinecone (or local fallback).
    Returns number of vectors upserted.
    """
    if not chunks:
        return 0

    texts = [c["text"] for c in chunks]
    embeddings = embed_texts(texts)
    index = get_pinecone_index()

    vectors = []
    for chunk, emb in zip(chunks, embeddings):
        vid = f"{project_id}:{chunk['chunk_id']}"
        meta = {
            "text": chunk["text"][:3000],  # Pinecone metadata limit
            "document_id": chunk["metadata"]["document_id"],
            "filename": chunk["metadata"]["filename"],
            "page_number": chunk["metadata"]["page_number"],
            "chunk_index": chunk["metadata"]["chunk_index"],
            "project_id": project_id,
        }
        vectors.append({"id": vid, "values": emb, "metadata": meta})

    if index is not None:
        # Batch upsert to Pinecone
        batch_size = 100
        for i in range(0, len(vectors), batch_size):
            batch = vectors[i:i+batch_size]
            index.upsert(vectors=[(v["id"], v["values"], v["metadata"]) for v in batch],
                         namespace=project_id)
    else:
        # Local fallback
        ns = _local_store.setdefault(project_id, [])
        ns.extend(vectors)

    return len(vectors)


def search_vectors(project_id: str, query: str, top_k: int = 8, min_score: float = 0.3) -> list[dict]:
    """
    Search for relevant chunks. Returns list of {text, metadata, score}.
    Filters out results below min_score threshold.
    """
    q_emb = embed_single(query)
    index = get_pinecone_index()

    if index is not None:
        results = index.query(
            vector=q_emb,
            top_k=top_k,
            include_metadata=True,
            namespace=project_id,
        )
        return [
            {
                "chunk_id": m.id.split(":")[-1] if ":" in m.id else m.id,
                "text": m.metadata.get("text", ""),
                "metadata": {
                    "document_id": m.metadata.get("document_id", ""),
                    "filename": m.metadata.get("filename", ""),
                    "page_number": m.metadata.get("page_number", 0),
                    "chunk_index": m.metadata.get("chunk_index", 0),
                },
                "score": round(m.score, 4),
            }
            for m in results.matches
            if m.score >= min_score  # Filter low-relevance chunks
        ]
    else:
        # Local cosine similarity search
        import numpy as np
        ns = _local_store.get(project_id, [])
        if not ns:
            return []

        q_arr = np.array(q_emb)
        scores = []
        for v in ns:
            v_arr = np.array(v["values"])
            sim = float(np.dot(q_arr, v_arr))
            scores.append((sim, v))

        scores.sort(key=lambda x: x[0], reverse=True)
        return [
            {
                "chunk_id": v["id"].split(":")[-1] if ":" in v["id"] else v["id"],
                "text": v["metadata"].get("text", ""),
                "metadata": {
                    "document_id": v["metadata"].get("document_id", ""),
                    "filename": v["metadata"].get("filename", ""),
                    "page_number": v["metadata"].get("page_number", 0),
                    "chunk_index": v["metadata"].get("chunk_index", 0),
                },
                "score": round(sim, 4),
            }
            for sim, v in scores[:top_k]
            if sim >= min_score
        ]
