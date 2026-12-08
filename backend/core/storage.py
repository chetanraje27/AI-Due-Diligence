"""
Supabase Storage — Cloud file storage for documents.
Falls back to local disk if Supabase is not configured.
"""
import os
import logging
import tempfile
from pathlib import Path
from typing import Optional
from backend.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_supabase_client = None


def _get_supabase():
    """Lazy-init Supabase client."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
        logger.warning("Supabase Storage not configured — using local disk fallback")
        return None

    try:
        from supabase import create_client
        _supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)

        # Ensure bucket exists
        try:
            _supabase_client.storage.get_bucket(settings.SUPABASE_BUCKET)
        except Exception:
            _supabase_client.storage.create_bucket(
                settings.SUPABASE_BUCKET,
                options={"public": False, "file_size_limit": settings.MAX_FILE_MB * 1024 * 1024},
            )
            logger.info(f"Created Supabase bucket: {settings.SUPABASE_BUCKET}")

        return _supabase_client
    except Exception as e:
        logger.error(f"Supabase init failed: {e}. Using local disk.")
        return None


def upload_file(project_id: str, file_id: str, ext: str, content: bytes) -> str:
    """
    Upload file to Supabase Storage (or local disk fallback).
    Returns the storage path (cloud key or local path).
    """
    storage_path = f"{project_id}/{file_id}{ext}"
    client = _get_supabase()

    if client is not None:
        try:
            bucket = client.storage.from_(settings.SUPABASE_BUCKET)
            bucket.upload(
                path=storage_path,
                file=content,
                file_options={"content-type": _mime_from_ext(ext)},
            )
            logger.info(f"Uploaded to Supabase: {storage_path} ({len(content)} bytes)")
            return f"supabase://{settings.SUPABASE_BUCKET}/{storage_path}"
        except Exception as e:
            logger.error(f"Supabase upload failed: {e}. Falling back to local disk.")

    # Local fallback
    local_dir = Path(settings.UPLOAD_DIR) / project_id
    local_dir.mkdir(parents=True, exist_ok=True)
    local_path = local_dir / f"{file_id}{ext}"
    with open(local_path, "wb") as f:
        f.write(content)
    logger.info(f"Saved locally: {local_path} ({len(content)} bytes)")
    return str(local_path)


def download_file(file_path: str) -> bytes:
    """
    Download file content from Supabase Storage or local disk.
    Returns raw bytes.
    """
    if file_path.startswith("supabase://"):
        # Parse: supabase://bucket/project_id/file_id.ext
        parts = file_path.replace("supabase://", "").split("/", 1)
        bucket_name = parts[0]
        object_path = parts[1]

        client = _get_supabase()
        if client is None:
            raise RuntimeError(f"Cannot download {file_path}: Supabase not configured")

        data = client.storage.from_(bucket_name).download(object_path)
        return data
    else:
        # Local file
        with open(file_path, "rb") as f:
            return f.read()


def download_to_temp(file_path: str, ext: str) -> str:
    """
    Download file to a local temp file for OCR processing.
    Returns the temp file path. Caller must clean up.
    """
    content = download_file(file_path)
    tmp = tempfile.NamedTemporaryFile(suffix=ext, delete=False)
    tmp.write(content)
    tmp.close()
    return tmp.name


def delete_file(file_path: str) -> bool:
    """Delete file from Supabase Storage or local disk."""
    if file_path.startswith("supabase://"):
        parts = file_path.replace("supabase://", "").split("/", 1)
        bucket_name = parts[0]
        object_path = parts[1]

        client = _get_supabase()
        if client is None:
            logger.warning(f"Cannot delete {file_path}: Supabase not configured")
            return False

        try:
            client.storage.from_(bucket_name).remove([object_path])
            logger.info(f"Deleted from Supabase: {object_path}")
            return True
        except Exception as e:
            logger.warning(f"Supabase delete failed: {e}")
            return False
    else:
        # Local file
        try:
            p = Path(file_path)
            if p.exists():
                p.unlink()
                return True
        except Exception as e:
            logger.warning(f"Local delete failed: {e}")
        return False


def get_public_url(file_path: str) -> Optional[str]:
    """Get a signed URL for temporary access (60 min expiry)."""
    if not file_path.startswith("supabase://"):
        return None

    parts = file_path.replace("supabase://", "").split("/", 1)
    bucket_name = parts[0]
    object_path = parts[1]

    client = _get_supabase()
    if client is None:
        return None

    try:
        result = client.storage.from_(bucket_name).create_signed_url(object_path, 3600)
        return result.get("signedURL")
    except Exception:
        return None


def _mime_from_ext(ext: str) -> str:
    """Map file extension to MIME type."""
    mime_map = {
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".xls": "application/vnd.ms-excel",
        ".csv": "text/csv",
        ".tsv": "text/tab-separated-values",
        ".txt": "text/plain",
        ".md": "text/markdown",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".tiff": "image/tiff",
        ".tif": "image/tiff",
        ".bmp": "image/bmp",
    }
    return mime_map.get(ext.lower(), "application/octet-stream")
