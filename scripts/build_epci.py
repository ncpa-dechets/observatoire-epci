"""
Base de comparaison inter-EPCI : ratios calculés pour chaque EPCI à partir du comparateur INSEE.

Entrées : data/config/comparaison.csv   ratios (numérateur, dénominateur, période)
          data/config/perimetres.json   périmètres de comparaison
          data/processed/epci_insee.csv (comparateur), epci_melodi.csv (Melodi),
          epci_finances.csv, epci_population_dgf.csv et epci_integration.csv (OFGL), epci_sinoe.csv (ADEME),
          epci_ref.csv, epci_membres.csv, communes_littoral.csv
Sorties (data/processed/, format long)
  - epci_comparaison.csv : 1 ligne = 1 EPCI × 1 ratio × 1 valeur (période en clair)
  - epci_attributs.csv   : 1 ligne par EPCI (nature, population, département, littoral, périmètres)

Termes (colonnes num et den) : « [coef*]mesure[@période] » séparés par |, additionnés ;
  ex. « 2*MELODI.TOUR_HOTEL_CH|3*MELODI.TOUR_CAMP_EMPL ». La période d'un terme peut forcer
  celle de la ligne. Période « last » = dernière disponible, « lastN » = les N dernières.

Types de ratio (colonne « type ») :
  valeur  somme des termes du numérateur à la période
  ratio   numérateur ÷ dénominateur × facteur ;
          le dénominateur est pris à periode_ref si elle est renseignée, sinon à la période
  moyenne moyenne d'une mesure sur plusieurs périodes (ex. last3)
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


SOURCES = ["epci_insee.csv", "epci_melodi.csv", "epci_finances.csv", "epci_sinoe.csv", "epci_population_dgf.csv",
           "epci_integration.csv"]


def charger_mesures() -> dict:
    parts = [pd.read_csv(P / f, dtype={"code_geo": str, "periode": str}) for f in SOURCES if (P / f).exists()]
    e = pd.concat(parts, ignore_index=True)
    e = e[(e.niveau_geo == "EPCI") & e.valeur.notna()]
    if e.duplicated(["code_geo", "id_mesure", "periode"]).any():
        raise ValueError("Doublons dans les sources EPCI (EPCI × mesure × période)")
    return {k: g.set_index("code_geo")["valeur"] for k, g in e.groupby(["id_mesure", "periode"])}


def periodes_dispo(M, mesure) -> list:
    """Périodes d'une mesure suffisamment renseignées (90 % de la meilleure couverture)."""
    n = {per: len(s) for (m, per), s in M.items() if m == mesure}
    if not n:
        raise KeyError(f"Mesure absente des sources : {mesure}")
    return sorted(per for per, k in n.items() if k >= 0.9 * max(n.values()))


def resoudre(M, mesure, periode) -> list:
    """« last » = dernière période disponible, « lastN » = les N dernières ; sinon la période donnée."""
    if str(periode).startswith("last"):
        n = int(str(periode)[4:] or 1)
        return periodes_dispo(M, mesure)[-n:]
    return str(periode).split("|")


def serie(M, mesure, periode):
    s = M.get((mesure, str(periode)))
    if s is None:
        raise KeyError(f"Mesure absente des sources : {mesure} à {periode}")
    return s


def termes(M, expr, per, utilisees) -> pd.Series:
    """Somme de termes « [coef*]mesure[@période] » séparés par |. Une composante absente → absent."""
    morceaux = []
    for t in expr.split("|"):
        coef, _, reste = t.rpartition("*")
        mesure, _, p = reste.partition("@")
        p = resoudre(M, mesure, p or per)[-1]
        utilisees.add(p)
        morceaux.append(serie(M, mesure, p) * (float(coef) if coef else 1.0))
    tab = pd.concat(morceaux, axis=1)
    return tab[tab.notna().all(axis=1)].sum(axis=1)


def calculer(M, r):
    """Renvoie (valeurs par EPCI, libellé de période)."""
    per = str(r.periode)
    ref = str(r.periode_ref) if pd.notna(r.periode_ref) and str(r.periode_ref) else None
    fac = float(r.facteur) if pd.notna(r.facteur) else 1.0
    vues = set()
    if r.type == "valeur":
        s = termes(M, r.num, per, vues)
    elif r.type == "ratio":
        num = termes(M, r.num, per, vues)
        den = termes(M, r.den, ref or per, set())   # le libellé suit la période du numérateur
        s = (num / den.where(den > 0)) * fac
    elif r.type == "moyenne":
        ps = resoudre(M, r.num, per)
        tab = pd.concat([serie(M, r.num, p) for p in ps], axis=1)
        s = tab[tab.notna().all(axis=1)].mean(axis=1)
        return s, f"moyenne {ps[0]}–{ps[-1]}"
    elif r.type == "tcam":
        a, b = serie(M, r.num, ref), serie(M, r.num, per)
        n = int(per) - int(ref)
        ok = (a > 0) & (b > 0)
        return ((b[ok] / a[ok]) ** (1 / n) - 1) * 100, f"{ref}–{per}"
    elif r.type == "solde":
        periodes = per.split("|")
        soldes = pd.concat([serie(M, r.num, p) - serie(M, r.num_moins, p) for p in periodes], axis=1)
        moy = soldes[soldes.notna().all(axis=1)].mean(axis=1)
        den = serie(M, r.den, ref)
        return moy / den.where(den > 0) * fac, f"{periodes[0]}–{periodes[-1]}"
    else:
        raise ValueError(f"Type de ratio inconnu : {r.type}")
    return s, " / ".join(sorted(vues))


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
        s, per = calculer(M, r)
        s = s.dropna()
        s = s[s.index.isin(ref.siren) & s.map(math.isfinite)]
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
