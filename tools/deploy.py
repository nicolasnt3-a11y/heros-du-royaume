"""Déploie public/ vers lan.nthill.be/mmo/ en FTPS explicite (n'envoie que les fichiers modifiés).

    FTP_USER=... FTP_PASS=... python tools/deploy.py
Ne touche à rien d'autre que le dossier mmo/ (et ne supprime jamais rien sur le serveur).
"""
import ftplib
import hashlib
import json
import os
import ssl
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MANIFEST = ROOT / "_tmp" / "deploy_manifest.json"
HOST = os.environ.get("FTP_HOST", "ftp.infographie-heaj.be")
REMOTE = "mmo"
SKIP = {"data"}          # la base SQLite du serveur ne doit jamais être écrasée


def main():
    user, pwd = os.environ.get("FTP_USER"), os.environ.get("FTP_PASS")
    if not user or not pwd:
        sys.exit("FTP_USER / FTP_PASS manquants")
    old = json.loads(MANIFEST.read_text()) if MANIFEST.exists() and "--all" not in sys.argv else {}
    files = [p for p in PUBLIC.rglob("*") if p.is_file() and p.relative_to(PUBLIC).parts[0] not in SKIP]
    todo = []
    new = {}
    for p in files:
        rel = p.relative_to(PUBLIC).as_posix()
        h = hashlib.sha1(p.read_bytes()).hexdigest()
        new[rel] = h
        if old.get(rel) != h:
            todo.append(rel)
    print(f"{len(todo)} fichier(s) à envoyer sur {len(files)}")
    if not todo:
        return
    ctx = ssl.create_default_context()
    ctx.check_hostname = False          # certificat mutualisé au nom de l'hébergeur
    ctx.verify_mode = ssl.CERT_NONE
    ftp = ftplib.FTP_TLS(HOST, context=ctx, timeout=60)
    ftp.login(user, pwd)
    ftp.prot_p()
    made = set()

    def ensure(d):
        parts = d.split("/")
        for i in range(1, len(parts) + 1):
            sub = "/".join(parts[:i])
            if sub in made:
                continue
            try:
                ftp.mkd(sub)
            except ftplib.error_perm:
                pass
            made.add(sub)

    for rel in todo:
        remote = f"{REMOTE}/{rel}"
        ensure(os.path.dirname(remote))
        with open(PUBLIC / rel, "rb") as f:
            ftp.storbinary(f"STOR {remote}", f)
        print("  ->", remote)
        old[rel] = new[rel]
        MANIFEST.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(json.dumps(old, indent=0))
    try:
        ftp.delete(f"{REMOTE}/ptest.php")   # sonde temporaire du début
    except ftplib.all_errors:
        pass
    ftp.quit()
    print("OK")


if __name__ == "__main__":
    main()
