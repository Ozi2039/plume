#!/usr/bin/env python3
"""Serveur local pour tester le site Plume (fichiers statiques uniquement).

Le site est statique : la clé API OpenRouter est stockée dans le navigateur
de l'utilisateur, et le navigateur appelle OpenRouter directement.

Lancement :
    python server.py
    Puis ouvrir http://localhost:3000
"""

from __future__ import annotations

import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(os.environ.get("PORT", "3000"))
DOSSIER_STATIQUE = Path(__file__).resolve().parent / "docs"


class Gestionnaire(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DOSSIER_STATIQUE), **kwargs)


def main() -> None:
    if not DOSSIER_STATIQUE.is_dir():
        sys.exit("Erreur : le dossier docs est introuvable.")
    serveur = ThreadingHTTPServer(("0.0.0.0", PORT), Gestionnaire)
    print(f"Serveur prêt sur http://localhost:{PORT}")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du serveur.")
    finally:
        serveur.server_close()


if __name__ == "__main__":
    main()
