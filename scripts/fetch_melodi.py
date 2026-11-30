"""
Mesures complémentaires au niveau EPCI depuis l'API Melodi de l'INSEE (sans clé).

Source : https://api.insee.fr/melodi — navettes domicile-travail, emploi au lieu de travail,
         population active et chômage, structure par âge, capacité d'hébergement touristique,
         base permanente des équipements (BPE).
Configuration : data/config/melodi.json (jeu, filtres de dimensions, une observation par EPCI).

Sorties (data/processed/, format long, même schéma que epci_insee.csv)
  - epci_melodi.csv        : 1 ligne = 1 EPCI × 1 période × 1 mesure × 1 valeur
  - epci_melodi_meta.json  : date d'extraction, empreinte du contenu

Chaque requête filtre toutes les dimensions sauf la géographie : si l'API renvoie plusieurs
observations pour un même EPCI, la configuration est incomplète et le script s'arrête.
L'API anonyme limite à 30 requêtes par minute : une pause est faite entre deux appels.

Usage : python scripts/fetch_melodi.py
"""
from datetime import date
from pathlib import Path
import hashlib
import io
import json
import sys
import time

import pandas as pd
import requests

API = "https://api.insee.fr/melodi/data"
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed"
CONF = RACINE / "data" / "config" / "melodi.json"
META = OUT / "epci_melodi_meta.json"
SIREN_NCPA = "200065563"
PAUSE = 2.1  # secondes : 30 requêtes par minute au plus


def requete(ds: str, filtres: dict) -> list:
    params = {"GEO": "EPCI", "maxResult": 10000, **filtres}
    url, obs, page = f"{API}/{ds}", [], 0
    while url:
        for essai in range(4):
            r = requests.get(url, params=params if page == 0 else None, timeout=180,
                             headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
            if r.status_code != 429:
                break
            time.sleep(20 * (essai + 1))
        r.raise_for_status()
        d = r.json()
        obs += d.get("observations", [])
        url = (d.get("paging") or {}).get("next")
        page += 1
        time.sleep(PAUSE)
    return obs


def lignes(obs: list, id_mesure: str) -> list:
    out, vus = [], {}
    for o in obs:
        dim = o["dimensions"]
        geo = dim["GEO"].rsplit("-", 1)[-1]
        cle = (geo, dim.get("TIME_PERIOD"))
        if cle in vus:
            diff = {k for k in dim if dim[k] != vus[cle].get(k)}
            raise ValueError(f"{id_mesure} : plusieurs observations pour {cle}, dimensions à filtrer {sorted(diff)}")
        vus[cle] = dim
        v = (o.get("measures") or {}).get("OBS_VALUE_NIVEAU", {}).get("value")
        att = o.get("attributes") or {}
        out.append({"code_geo": geo, "niveau_geo": "EPCI", "id_mesure": id_mesure,
                    "periode": dim.get("TIME_PERIOD"), "valeur": v,
                    "statut_obs": att.get("OBS_STATUS", ""), "statut_conf": att.get("CONF_STATUS", "")})
    return out


def completer_zeros(rows: list, id_mesure: str, sirens: set) -> list:
    """Dénombrements : un EPCI absent du résultat n'a aucun équipement ou hébergement de ce type."""
    if not rows:
        return rows
    periode = pd.Series([r["periode"] for r in rows]).mode()[0]
    presents = {r["code_geo"] for r in rows if r["periode"] == periode}
    return rows + [{"code_geo": s, "niveau_geo": "EPCI", "id_mesure": id_mesure, "periode": periode,
                    "valeur": 0.0, "statut_obs": "zéro (absent de la BPE ou de l'offre touristique)",
                    "statut_conf": ""} for s in sorted(sirens - presents)]


def main() -> int:
    conf = json.loads(CONF.read_text(encoding="utf-8"))
    sirens = set(pd.read_csv(OUT / "epci_ref.csv", dtype={"siren": str})["siren"])
    print("Mesures complémentaires INSEE Melodi (niveau EPCI)")
    toutes = []
    for m in conf["mesures"]:
        idm = f"MELODI.{m['id']}"
        rows = lignes(requete(m["ds"], m["filtres"]), idm)
        if m.get("zero_si_absent"):
            rows = completer_zeros(rows, idm, sirens)
        n = len({r["code_geo"] for r in rows} & sirens)
        print(f"  {idm:<26} {n:>5} EPCI du référentiel")
        if n < 0.95 * len(sirens):
            print(f"ERREUR : {idm} ne couvre que {n} EPCI — vérifier les filtres")
            return 1
        toutes += rows
    bpe = conf["bpe"]
    for groupe, types in bpe["types"].items():
        for t in types:
            idm = f"BPE.{t}"
            if any(r["id_mesure"] == idm for r in toutes):
                continue
            rows = completer_zeros(lignes(requete("DS_BPE", {**bpe["filtres"], "FACILITY_TYPE": t}), idm), idm, sirens)
            toutes += rows
        print(f"  BPE {groupe:<22} {len(types):>5} types d'équipements")

    df = pd.DataFrame(toutes).sort_values(["id_mesure", "periode", "code_geo"])
    if SIREN_NCPA not in set(df["code_geo"]):
        print("ERREUR : NCPA absente des résultats Melodi")
        return 1
    tampon = io.StringIO()
    df.to_csv(tampon, index=False, lineterminator="\n")
    contenu = tampon.getvalue()
    sha = hashlib.sha256(contenu.encode("utf-8")).hexdigest()
    if META.exists() and json.loads(META.read_text(encoding="utf-8")).get("sha256") == sha:
        print("  contenu inchangé : rien à écrire")
        return 0
    (OUT / "epci_melodi.csv").write_text(contenu, encoding="utf-8")
    META.write_text(json.dumps({"source": API, "sha256": sha, "date_extraction": date.today().isoformat(),
                                "nb_lignes": int(len(df)), "nb_mesures": int(df["id_mesure"].nunique())},
                               ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  epci_melodi.csv   {len(df):>7} lignes, {df['id_mesure'].nunique()} mesures")
    return 0


if __name__ == "__main__":
    sys.exit(main())
