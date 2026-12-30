"""Private local storage adapter for development and staging tests."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status


# Fixed types per extension: the type a browser sends is free text.
CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".txt": "text/plain",
}
MAX_NAME_CHARS = 255  # case_attachments.original_name
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


async def store_private_upload(
    upload: UploadFile,
    *,
    case_id: str,
    root: str,
) -> tuple[str, str, str, int, str]:
    """Store an upload under a generated key, never under its original name.

    Returns name, storage key, content type, size and SHA-256.
    """

    original_name = re.sub(r"[\x00-\x1f\x7f]", "", Path(upload.filename or "").name)
    suffix = Path(original_name).suffix.lower()
    if not original_name or suffix not in CONTENT_TYPES:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Bestandstype niet toegestaan")

    content = await upload.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Bestand is groter dan 10 MB")
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Leeg bestand is niet toegestaan")

    digest = hashlib.sha256(content).hexdigest()
    storage_key = f"cases/{case_id}/{uuid4().hex}{suffix}"
    destination = Path(root).resolve() / storage_key
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(content)
    if len(original_name) > MAX_NAME_CHARS:
        original_name = original_name[: MAX_NAME_CHARS - len(suffix)] + suffix
    return original_name, storage_key, CONTENT_TYPES[suffix], len(content), digest
