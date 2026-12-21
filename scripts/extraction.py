"""
Écriture des fichiers récupérés et de leur date d'extraction (fetch_ofgl.py, fetch_sinoe.py).

La date affichée sur le site est celle du dernier CHANGEMENT de contenu : une valeur corrigée
à la source la fait avancer, une republication à l'identique la laisse en place.
"""
from datetime import date
from pathlib import Path
import json

import pandas as pd


def ecrire_csv(chemin: Path, table: pd.DataFrame) -> bool:
    """Écrit la table en CSV ; vrai si le contenu diffère de celui déjà en place."""
    contenu = table.to_csv(index=False, lineterminator="\n")
    if chemin.exists() and chemin.read_text(encoding="utf-8") == contenu:
        return False
    chemin.write_text(contenu, encoding="utf-8", newline="\n")
    return True


def dater(meta: Path, change: bool, **infos) -> None:
    """Met à jour le fichier de métadonnées ; la date n'avance que si le contenu a changé."""
    ancien = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
    nouveau = {**ancien, **infos}
    if change or not ancien.get("date_extraction"):
        nouveau["date_extraction"] = date.today().isoformat()
    if nouveau != ancien:
        meta.write_text(json.dumps(nouveau, ensure_ascii=False, indent=2), encoding="utf-8")
