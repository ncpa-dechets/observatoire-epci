"""
Base de comparaison inter-EPCI : ratios calculés pour chaque EPCI à partir du comparateur INSEE.

Entrées : data/config/comparaison.csv   ratios (numérateur, dénominateur, période)
          data/config/perimetres.json   périmètres de comparaison
          data/processed/epci_insee.csv, epci_ref.csv, epci_membres.csv, communes_littoral.csv
Sorties (data/processed/, format long)
  - epci_comparaison.csv : 1 ligne = 1 EPCI × 1 ratio × 1 valeur (période en clair)
  - epci_attributs.csv   : 1 ligne par EPCI (nature, population, département, littoral, périmètres)

Types de ratio (colonne « type ») :
  valeur  mesure brute à la période
  ratio   somme des numérateurs (séparés par |) ÷ dénominateur × facteur ;
          le dénominateur est pris à periode_ref si elle est renseignée, sinon à la période
  tcam    croissance annuelle moyenne entre periode_ref et periode, en %/an
  solde   moyenne annuelle de (num − num_moins) sur les périodes listées ÷ dénominateur
          à periode_ref × facteur

Aucune valeur n'est imputée : une composante absente donne un ratio absent.

Usage : python scripts/build_epci.py
"""
from pathlib import Path
import json
import math
import sys

import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
P = RACINE / "data" / "processed"
CONF = RACINE / "data" / "config"
SIREN_NCPA = "200065563"


def charger_mesures() -> dict:
    e = pd.read_csv(P / "epci_insee.csv", dtype={"code_geo": str, "periode": str})
    e = e[(e.niveau_geo == "EPCI") & e.valeur.notna()]
    if e.duplicated(["code_geo", "id_mesure", "periode"]).any():
        raise ValueError("Doublons dans epci_insee.csv (EPCI × mesure × période)")
    return {k: g.set_index("code_geo")["valeur"] for k, g in e.groupby(["id_mesure", "periode"])}


def serie(M, mesure, periode):
    s = M.get((mesure, str(periode)))
    if s is None:
        raise KeyError(f"Mesure absente du comparateur : {mesure} à {periode}")
    return s


def calculer(M, r) -> pd.Series:
    per = str(r.periode)
    ref = str(r.periode_ref) if pd.notna(r.periode_ref) and str(r.periode_ref) else None
    fac = float(r.facteur) if pd.notna(r.facteur) else 1.0
    if r.type == "valeur":
        return serie(M, r.num, per)
    if r.type == "ratio":
        nums = [serie(M, n, per) for n in r.num.split("|")]
        num = pd.concat(nums, axis=1).sum(axis=1, min_count=len(nums))
        num = num[pd.concat(nums, axis=1).notna().all(axis=1)]
        den = serie(M, r.den, ref or per)
        return (num / den.where(den > 0)) * fac
    if r.type == "tcam":
        a, b = serie(M, r.num, ref), serie(M, r.num, per)
        n = int(per) - int(ref)
        ok = (a > 0) & (b > 0)
        return ((b[ok] / a[ok]) ** (1 / n) - 1) * 100
    if r.type == "solde":
        periodes = per.split("|")
        soldes = pd.concat([serie(M, r.num, p) - serie(M, r.num_moins, p) for p in periodes], axis=1)
        moy = soldes[soldes.notna().all(axis=1)].mean(axis=1)
        den = serie(M, r.den, ref)
        return moy / den.where(den > 0) * fac
    raise ValueError(f"Type de ratio inconnu : {r.type}")


def libelle_periode(r) -> str:
    if r.type == "tcam":
        return f"{r.periode_ref}–{r.periode}"
    if r.type == "solde":
        p = str(r.periode).split("|")
        return f"{p[0]}–{p[-1]}"
    return str(r.periode)


def dans(attr, regle, tx_rs) -> bool:
    if regle.get("natures") and attr["nature"] not in regle["natures"]:
        return False
    pop = attr["population"] or 0
    if "pop_min" in regle and pop < regle["pop_min"]:
        return False
    if "pop_max" in regle and pop > regle["pop_max"]:
        return False
    if regle.get("littoral") and attr["nb_communes_littoral"] == 0:
        return False
    if "tx_rs_min" in regle and not (tx_rs is not None and tx_rs >= regle["tx_rs_min"]):
        return False
    return True


def main() -> int:
    print("Base de comparaison inter-EPCI")
    ratios = pd.read_csv(CONF / "comparaison.csv", dtype=str)
    perim = json.loads((CONF / "perimetres.json").read_text(encoding="utf-8"))
    ref = pd.read_csv(P / "epci_ref.csv", dtype={"siren": str, "departement_principal": str})
    membres = pd.read_csv(P / "epci_membres.csv", dtype=str)
    littoral = pd.read_csv(P / "communes_littoral.csv", dtype=str)
    M = charger_mesures()

    lignes = []
    for r in ratios.itertuples():
        s = calculer(M, r).dropna()
        s = s[s.index.isin(ref.siren) & s.map(math.isfinite)]
        per = libelle_periode(r)
        lignes += [{"siren": k, "id_ratio": r.id, "periode": per, "valeur": round(float(v), 6)}
                   for k, v in s.items()]
        print(f"  {r.id:<10} {len(s):>5} EPCI   période {per}")
    comp = pd.DataFrame(lignes).sort_values(["id_ratio", "siren"])

    nb_lit = (membres[membres.code_insee.isin(littoral.code_insee)]
              .groupby("siren_epci").size())
    tx_rs = comp[comp.id_ratio == "TX_RS"].set_index("siren")["valeur"]
    attrs = []
    for e in ref.itertuples():
        a = {"siren": e.siren, "nom": e.nom, "nature": e.nature,
             "population": int(e.population_municipale) if pd.notna(e.population_municipale) else None,
             "departement": e.departement_principal, "nb_communes": e.nb_communes,
             "nb_communes_littoral": int(nb_lit.get(e.siren, 0))}
        rs = tx_rs.get(e.siren)
        a["perimetres"] = "|".join(p["id"] for p in perim["perimetres"] if dans(a, p, rs))
        a["groupes_agglo"] = "|".join(k for k, g in perim["groupes_agglo"].items()
                                      if not k.startswith("_") and dans(a, g, rs))
        attrs.append(a)
    attrs = pd.DataFrame(attrs).sort_values("siren")

    comp.to_csv(P / "epci_comparaison.csv", index=False, lineterminator="\n")
    attrs.to_csv(P / "epci_attributs.csv", index=False, lineterminator="\n")
    print(f"  epci_comparaison.csv  {len(comp):>6} valeurs")
    print(f"  epci_attributs.csv    {len(attrs):>6} EPCI")
    for p in perim["perimetres"]:
        n = attrs.perimetres.str.split("|").map(lambda x: p["id"] in x).sum()
        print(f"  périmètre {p['id']:<7} {n:>5} EPCI  ({p['libelle']})")
    ncpa = attrs[attrs.siren == SIREN_NCPA]
    if ncpa.empty:
        print("ERREUR : NCPA absente")
        return 1
    print(f"  NCPA : {ncpa.iloc[0].nb_communes_littoral} communes littorales, "
          f"périmètres « {ncpa.iloc[0].perimetres} »")
    return 0


if __name__ == "__main__":
    sys.exit(main())
