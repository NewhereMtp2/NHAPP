"""Object storage provider port + implementations (ADR-039).

MinIO (S3-compatible) self-hosted; portable to S3/R2 with no code change. The DB only
stores object URLs (`images.url`, `users.avatar_url`) as strings, so swapping backends
never touches the schema. Uploads go direct-to-storage via presigned PUT URLs.
"""

from __future__ import annotations

import secrets
from functools import lru_cache
from typing import Any, Protocol

from app.core.config import get_settings

PRESIGN_TTL = 3600  # seconds


class StorageProvider(Protocol):
    def ensure_bucket(self) -> None: ...

    def object_key(self, entity_type: str, filename: str) -> str: ...

    def presigned_put(self, key: str, content_type: str) -> str: ...

    def presigned_get(self, key: str) -> str: ...

    def public_url(self, key: str) -> str: ...


def _key(entity_type: str, filename: str) -> str:
    # Unique per upload, no PII in the path. The prefix must NOT be derived from the filename:
    # two users uploading their own `IMG_0001.jpg` would otherwise land on the same key and
    # silently overwrite each other's avatar.
    safe = filename.rsplit("/", 1)[-1].replace(" ", "_")
    return f"{entity_type}/{secrets.token_hex(8)}-{safe}"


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


def _s3_client(endpoint: str) -> Any:
    import boto3  # local import: only needed in real mode
    from botocore.client import Config

    s = get_settings()
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=s.minio_access_key,
        aws_secret_access_key=s.minio_secret_key,
        region_name=s.minio_region,
        # Path-style is what MinIO serves and what `public_url()` builds; `auto` can sign
        # against a virtual-host URL (`newhere.s3.example.com`) that nothing resolves.
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


class MinioStorageProvider:
    """S3-compatible storage via boto3 (works against MinIO, S3, R2)."""

    def __init__(self) -> None:
        s = get_settings()
        self._bucket = s.minio_bucket
        self._public_url = s.minio_public_url.rstrip("/")
        self._client = _s3_client(s.minio_endpoint)
        # Presigned URLs are handed to the *browser*, so they must be signed against the host the
        # browser can reach: in Docker the API talks to MinIO over the compose network
        # (`http://minio:9000`) while the browser only resolves `s3.<domain>`. SigV4 binds the
        # signature to the host, so a post-hoc URL rewrite would invalidate it — the signing
        # client has to be bound to the public endpoint itself.
        self._signer = (
            self._client
            if self._public_url == s.minio_endpoint.rstrip("/")
            else _s3_client(self._public_url)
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
        return self._signer.generate_presigned_url(
            "put_object",
            Params={"Bucket": self._bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=PRESIGN_TTL,
        )

    def presigned_get(self, key: str) -> str:
        return self._signer.generate_presigned_url(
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
