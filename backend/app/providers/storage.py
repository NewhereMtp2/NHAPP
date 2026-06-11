"""Object storage provider port + implementations (ADR-039).

MinIO (S3-compatible) self-hosted; portable to S3/R2 with no code change. The DB only
stores object URLs (`images.url`, `users.avatar_url`) as strings, so swapping backends
never touches the schema. Uploads go direct-to-storage via presigned PUT URLs.
"""

from __future__ import annotations

import hashlib
from functools import lru_cache
from typing import Protocol

from app.core.config import get_settings

PRESIGN_TTL = 3600  # seconds


class StorageProvider(Protocol):
    def ensure_bucket(self) -> None: ...

    def object_key(self, entity_type: str, filename: str) -> str: ...

    def presigned_put(self, key: str, content_type: str) -> str: ...

    def presigned_get(self, key: str) -> str: ...

    def public_url(self, key: str) -> str: ...


def _key(entity_type: str, filename: str) -> str:
    # Stable-ish, collision-resistant key; no PII in the path.
    safe = filename.rsplit("/", 1)[-1].replace(" ", "_")
    digest = hashlib.sha256(f"{entity_type}/{filename}".encode()).hexdigest()[:16]
    return f"{entity_type}/{digest}-{safe}"


class StubStorageProvider:
    """Deterministic local URLs; no network. Used in tests and stub mode."""

    def ensure_bucket(self) -> None:
        return None

    def object_key(self, entity_type: str, filename: str) -> str:
        return _key(entity_type, filename)

    def presigned_put(self, key: str, content_type: str) -> str:
        return f"https://stub.storage.local/put/{key}"

    def presigned_get(self, key: str) -> str:
        return f"https://stub.storage.local/get/{key}"

    def public_url(self, key: str) -> str:
        return f"https://stub.storage.local/{key}"


class MinioStorageProvider:
    """S3-compatible storage via boto3 (works against MinIO, S3, R2)."""

    def __init__(self) -> None:
        import boto3  # local import: only needed in real mode

        s = get_settings()
        self._bucket = s.minio_bucket
        self._public_url = s.minio_public_url.rstrip("/")
        self._client = boto3.client(
            "s3",
            endpoint_url=s.minio_endpoint,
            aws_access_key_id=s.minio_access_key,
            aws_secret_access_key=s.minio_secret_key,
        )

    def ensure_bucket(self) -> None:
        import json

        from botocore.exceptions import ClientError

        try:
            self._client.head_bucket(Bucket=self._bucket)
        except ClientError:
            self._client.create_bucket(Bucket=self._bucket)
        # Public read for objects: event/offer covers are served via unsigned `public_url`, so the
        # bucket must allow anonymous GET (idempotent; safe to re-apply on every startup).
        self._client.put_bucket_policy(
            Bucket=self._bucket,
            Policy=json.dumps(
                {
                    "Version": "2012-10-17",
                    "Statement": [
                        {
                            "Effect": "Allow",
                            "Principal": {"AWS": ["*"]},
                            "Action": ["s3:GetObject"],
                            "Resource": [f"arn:aws:s3:::{self._bucket}/*"],
                        }
                    ],
                }
            ),
        )

    def object_key(self, entity_type: str, filename: str) -> str:
        return _key(entity_type, filename)

    def presigned_put(self, key: str, content_type: str) -> str:
        return self._client.generate_presigned_url(
            "put_object",
            Params={"Bucket": self._bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=PRESIGN_TTL,
        )

    def presigned_get(self, key: str) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self._bucket, "Key": key},
            ExpiresIn=PRESIGN_TTL,
        )

    def public_url(self, key: str) -> str:
        return f"{self._public_url}/{self._bucket}/{key}"


@lru_cache
def get_storage_provider() -> StorageProvider:
    if get_settings().storage_is_real:
        return MinioStorageProvider()
    return StubStorageProvider()
