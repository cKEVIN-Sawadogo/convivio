"""
Couche de stockage abstraite pour les fichiers (invitations, photos).

Deux implementations derriere la meme interface :
  - LocalStorage : disque (par defaut, developpement).
  - S3Storage    : stockage objet compatible S3 (AWS S3, Cloudflare R2...).

Le reste de l'application n'appelle JAMAIS le disque ni S3 directement :
il passe par get_storage(). On peut donc changer de backend sans toucher
au code metier (meme principe que la couche paiement).

Les "cles" sont des chemins logiques type "evenementId/code/recto.png".
"""

import io
import os
import shutil

import config


class Storage:
    def save(self, key: str, data: bytes, content_type: str = "image/png"):
        raise NotImplementedError

    def read(self, key: str):
        """Retourne les octets, ou None si absent."""
        raise NotImplementedError

    def exists(self, key: str) -> bool:
        raise NotImplementedError

    def delete_prefix(self, prefix: str):
        """Supprime tout ce qui commence par ce prefixe (ex. un evenement)."""
        raise NotImplementedError

    def lister_prefix(self, prefix: str):
        """Liste les cles existantes sous ce prefixe (ordre indifferent)."""
        raise NotImplementedError


class LocalStorage(Storage):
    def __init__(self, base_dir: str):
        self.base = base_dir

    def _chemin(self, key: str) -> str:
        return os.path.join(self.base, *key.split("/"))

    def save(self, key, data, content_type="image/png"):
        p = self._chemin(key)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as f:
            f.write(data)

    def read(self, key):
        p = self._chemin(key)
        if not os.path.exists(p):
            return None
        with open(p, "rb") as f:
            return f.read()

    def exists(self, key):
        return os.path.exists(self._chemin(key))

    def delete_prefix(self, prefix):
        p = self._chemin(prefix)
        if os.path.isdir(p):
            shutil.rmtree(p, ignore_errors=True)
        elif os.path.exists(p):
            os.remove(p)

    def lister_prefix(self, prefix):
        dossier = self._chemin(prefix)
        if not os.path.isdir(dossier):
            return []
        cles = []
        for racine, _dirs, fichiers in os.walk(dossier):
            for f in fichiers:
                chemin = os.path.join(racine, f)
                rel = os.path.relpath(chemin, self.base).replace(os.sep, "/")
                cles.append(rel)
        return cles


class S3Storage(Storage):
    """Compatible AWS S3 et Cloudflare R2 (via endpoint_url)."""

    def __init__(self):
        import boto3  # import paresseux : dependance requise seulement en mode S3
        self.bucket = config.S3_BUCKET
        self.client = boto3.client(
            "s3",
            endpoint_url=config.S3_ENDPOINT_URL or None,
            region_name=config.S3_REGION or None,
            aws_access_key_id=config.S3_ACCESS_KEY or None,
            aws_secret_access_key=config.S3_SECRET_KEY or None,
        )

    def save(self, key, data, content_type="image/png"):
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def read(self, key):
        try:
            obj = self.client.get_object(Bucket=self.bucket, Key=key)
            return obj["Body"].read()
        except Exception:
            return None

    def exists(self, key):
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

    def delete_prefix(self, prefix):
        paginator = self.client.get_paginator("list_objects_v2")
        a_supprimer = []
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                a_supprimer.append({"Key": obj["Key"]})
        for i in range(0, len(a_supprimer), 1000):
            lot = a_supprimer[i:i + 1000]
            if lot:
                self.client.delete_objects(Bucket=self.bucket, Delete={"Objects": lot})

    def lister_prefix(self, prefix):
        paginator = self.client.get_paginator("list_objects_v2")
        cles = []
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                cles.append(obj["Key"])
        return cles


_instance = None


def get_storage() -> Storage:
    global _instance
    if _instance is None:
        if config.STORAGE_BACKEND == "s3":
            _instance = S3Storage()
        else:
            _instance = LocalStorage(config.STORAGE_DIR)
    return _instance
