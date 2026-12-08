"""
Pyramide des âges de NCPA, de ses communes et de la France, depuis l'API Melodi de l'INSEE (sans clé).

Source : https://api.insee.fr/melodi, jeu DS_RP_TD_POPULATION_AGESEX_PRINC
         (« Population détaillée par sexe et âge », tableau POP1 du recensement) :
         population par âge révolu (0 à 99 ans, puis 100 ans ou plus) et par sexe.
Territoires : NCPA, les communes de data/processed/communes.csv, la France (référence).

Sorties (data/processed/, format long)
  - pyramide_ages.csv        : 1 ligne = 1 territoire × 1 sexe × 1 âge × 1 effectif
  - pyramide_ages_meta.json  : millésime, date d'extraction, empreinte du contenu

Les effectifs sont des estimations pondérées de l'INSEE : ils portent des décimales.
Contrôles : 101 âges pour chaque sexe et chaque territoire ; total de chaque commune à moins de 1 %
de la population municipale déjà connue (I001, valeurs_communes.csv) ; total de l'EPCI égal à la
somme des communes.

Usage : python scripts/fetch_pyramide.py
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
DS = "DS_RP_TD_POPULATION_AGESEX_PRINC"
PERIODE = "2023"
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed"
META = OUT / "pyramide_ages_meta.json"
SIREN_NCPA = "200065563"
PAUSE = 2.1  # secondes : 30 requêtes par minute au plus
AGES = [f"Y{i}" for i in range(100)] + ["Y_GE100"]


def requete(geo: str) -> list:
    params = {"GEO": geo, "TIME_PERIOD": PERIODE, "maxResult": 1000}
    url, obs, page = f"{API}/{DS}", [], 0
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


def lignes(obs: list, code: str, niveau: str) -> list:
    out, vus = [], set()
    for o in obs:
        dim = o["dimensions"]
        sexe, age = dim.get("SEX"), dim.get("AGE")
        if sexe not in ("F", "M") or age not in AGES:
            continue
        if (sexe, age) in vus:
            raise ValueError(f"{code} : plusieurs observations pour {sexe} {age}")
        vus.add((sexe, age))
        v = (o.get("measures") or {}).get("OBS_VALUE_NIVEAU", {}).get("value")
        out.append({"code_geo": code, "niveau_geo": niveau, "sexe": sexe,
                    "age": 100 if age == "Y_GE100" else int(age[1:]), "valeur": v})
    manquants = len(AGES) * 2 - len(vus)
    if manquants:
        raise ValueError(f"{code} : {manquants} couples sexe × âge manquants")
    return out


def main() -> int:
    communes = pd.read_csv(OUT / "communes.csv", dtype={"code_insee": str})
    territoires = ([("EPCI-" + SIREN_NCPA, SIREN_NCPA, "EPCI"), ("FRANCE-F", "FRANCE", "France")]
                   + [("COM-" + c, c, "Commune") for c in communes.code_insee])
    print(f"Pyramide des âges INSEE Melodi ({DS}, {PERIODE}) : {len(territoires)} territoires")

    toutes = []
    for geo, code, niveau in territoires:
        toutes += lignes(requete(geo), code, niveau)
    df = pd.DataFrame(toutes)
    df["valeur"] = df["valeur"].astype(float).round(3)

    # Contrôle de cohérence avec la population municipale du classeur
    ref = pd.read_csv(OUT / "valeurs_communes.csv", dtype={"code_geo": str})
    ref = ref[(ref.id_indicateur == "I001") & (ref.annee == int(PERIODE))].set_index("code_geo")["valeur"]
    totaux = df.groupby("code_geo")["valeur"].sum()
    ecarts = []
    for code, tot in totaux.items():
        if code in ref.index and ref[code]:
            e = abs(tot / ref[code] - 1)
            if e > 0.01:
                ecarts.append(f"{code} : {tot:.0f} contre {ref[code]:.0f}")
    somme_communes = totaux[list(communes.code_insee)].sum()
    if abs(totaux[SIREN_NCPA] / somme_communes - 1) > 0.001:
        ecarts.append(f"{SIREN_NCPA} : {totaux[SIREN_NCPA]:.0f} contre {somme_communes:.0f} (somme des communes)")
    if ecarts:
        print("ERREUR : totaux éloignés de la population municipale I001 " + PERIODE)
        print("  " + "\n  ".join(ecarts))
        return 1
    milliers = lambda x: f"{x:,.0f}".replace(",", " ")
    print(f"  NCPA {milliers(totaux[SIREN_NCPA])} habitants, France {milliers(totaux['FRANCE'])}")

    df = df.sort_values(["niveau_geo", "code_geo", "sexe", "age"])
    tampon = io.StringIO()
    df.to_csv(tampon, index=False, lineterminator="\n")
    contenu = tampon.getvalue()
    sha = hashlib.sha256(contenu.encode("utf-8")).hexdigest()
    if META.exists() and json.loads(META.read_text(encoding="utf-8")).get("sha256") == sha:
        print("  contenu inchangé : rien à écrire")
        return 0
    (OUT / "pyramide_ages.csv").write_text(contenu, encoding="utf-8")
    META.write_text(json.dumps({"source": f"{API}/{DS}", "periode": PERIODE, "sha256": sha,
                                "date_extraction": date.today().isoformat(),
                                "nb_territoires": int(df["code_geo"].nunique()), "nb_lignes": int(len(df))},
                               ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  pyramide_ages.csv {len(df):>7} lignes, {df['code_geo'].nunique()} territoires")
    return 0


if __name__ == "__main__":
    sys.exit(main())
