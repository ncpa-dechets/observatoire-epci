"""
Contrôles de cohérence des données traitées.

Chaque contrôle formalise une vérification faite à la main lors de la construction
du tableau de bord. Une ERREUR bloque la publication ; un AVERTISSEMENT est signalé
dans l'interface de GitHub Actions sans bloquer.

Usage : python scripts/check_data.py
"""
from pathlib import Path
import json
import os
import sys

import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
P = RACINE / "data" / "processed"
EN_CI = os.environ.get("GITHUB_ACTIONS") == "true"

NB_COMMUNES = 38
# Indicateurs stockés en fraction (0-1) alors que l'unité déclarée est « % »
FRACTION = {"I092", "I093", "I094", "I097", "I099", "I383"}
# Indicateurs stockés en vrai pourcentage (0-100)
POURCENT = {"I055", "I075", "I076", "I078", "I079"}

erreurs, avertissements = [], []


def erreur(msg):
    erreurs.append(msg)
    print(f"::error::{msg}" if EN_CI else f"  ERREUR  {msg}")


def avert(msg):
    avertissements.append(msg)
    print(f"::warning::{msg}" if EN_CI else f"  ATTENTION  {msg}")


def ok(msg):
    print(f"  ok  {msg}")


def table(v):
    """Accès rapide : (indicateur, scénario, commune, année) -> valeur."""
    return {(r.id_indicateur, r.scenario, r.code_geo, r.annee): r.valeur
            for r in v.itertuples()}


def controle_somme(t, total, parties, libelle, tol=0.01):
    n = ko = 0
    for (i, sc, c, a), val in t.items():
        if i != total or sc:
            continue
        comp = [t.get((p, "", c, a)) for p in parties]
        if any(x is None for x in comp):
            continue
        n += 1
        if abs(val - sum(comp)) > tol:
            ko += 1
    if n == 0:
        avert(f"{libelle} : aucun couple testable")
    elif ko:
        erreur(f"{libelle} : {ko} incohérences sur {n} couples")
    else:
        ok(f"{libelle} ({n} couples)")


def controle_comparaison(t):
    fc, fa = P / "epci_comparaison.csv", P / "epci_attributs.csv"
    if not (fc.exists() and fa.exists()):
        avert("base de comparaison inter-EPCI absente : lancer build_epci.py")
        return
    comp = pd.read_csv(fc, dtype={"siren": str})
    attr = pd.read_csv(fa, dtype={"siren": str}, keep_default_na=False)
    ratios = pd.read_csv(RACINE / "data" / "config" / "comparaison.csv", dtype=str)
    perim = json.loads((RACINE / "data" / "config" / "perimetres.json").read_text(encoding="utf-8"))
    n_epci = len(attr)

    absents = sorted(set(ratios["id"]) - set(comp["id_ratio"]))
    if absents:
        erreur(f"ratios de comparaison sans aucune valeur : {absents}")
    couverture = comp.groupby("id_ratio")["siren"].nunique()
    # Finances : quelques EPCI n'ont pas de comptes publiés ou une épargne négative.
    # Déchets : seuls les EPCI qui exercent eux-mêmes la collecte sont décrits (environ deux sur trois),
    # et le total DMA seulement pour ceux qui exercent aussi collecte séparée et déchèteries (un sur deux).
    SEUILS = {"Finances": 0.90, "Intégration": 0.90, "Déchets": 0.45, "Service déchets": 0.45}
    seuil = {r.id: SEUILS.get(r.theme, 0.95) for r in ratios.itertuples()}
    faibles = {k: int(n) for k, n in couverture.items() if n < seuil.get(k, 0.95) * n_epci}
    (erreur if faibles else ok)(f"couverture des ratios >= 95 % des EPCI (90 % en finances et intégration, 45 % en déchets "
                                f"et service déchets) {faibles or ''}".strip())

    pct = set(ratios.loc[ratios.get("part", "non") == "oui", "id"])
    hors = comp[comp.id_ratio.isin(pct) & ((comp.valeur < 0) | (comp.valeur > 100))]
    (erreur if len(hors) else ok)(f"parts en % comprises entre 0 et 100 ({len(hors)} hors bornes)")

    ncpa = comp[comp.siren == "200065563"].set_index("id_ratio")["valeur"]
    manquants = sorted(set(ratios["id"]) - set(ncpa.index))
    (erreur if manquants else ok)(f"NCPA renseignée sur tous les ratios {manquants or ''}".strip())

    # Cohérence avec le classeur communal : mêmes sources INSEE, agrégées de deux façons
    rs = sum(t.get(("I041", "", c, 2023), 0) for c in {k[2] for k in t})
    parc = sum(t.get(("I039", "", c, 2023), 0) for c in {k[2] for k in t})
    if parc and "TX_RS" in ncpa:
        ecart = abs(ncpa["TX_RS"] - rs / parc * 100)
        (erreur if ecart > 1 else ok)(
            f"% résidences secondaires NCPA 2023 : comparateur {ncpa['TX_RS']:.1f} / classeur "
            f"{rs / parc * 100:.1f} (écart {ecart:.2f} pt, tolérance 1)")

    # Hébergement touristique : Melodi et classeur communal, même source INSEE, même millésime
    fm = P / "epci_melodi.csv"
    if fm.exists():
        m = pd.read_csv(fm, dtype={"code_geo": str, "periode": str})
        m = m[m.code_geo == "200065563"].set_index("id_mesure")
        for mesure, ind in [("MELODI.TOUR_HOTEL_CH", "I385"), ("MELODI.TOUR_CAMP_EMPL", "I387"),
                            ("MELODI.TOUR_AHC_LITS", "I390")]:
            if mesure not in m.index:
                erreur(f"{mesure} absente pour NCPA")
                continue
            an = int(m.loc[mesure, "periode"])
            vals = [t.get((ind, "", c, an)) for c in {k[2] for k in t}]
            if any(x is None for x in vals):
                avert(f"{ind} {an} incomplet dans le classeur : comparaison avec Melodi impossible")
                continue
            a, b = float(m.loc[mesure, "valeur"]), sum(vals)
            (erreur if abs(a - b) > 0.02 * max(b, 1) else ok)(
                f"{ind} {an} NCPA : Melodi {a:.0f} / classeur {b:.0f} (tolérance 2 %)")

    # Concordance des identifiants : chaque source doit retrouver le référentiel Etalab
    for f in ("epci_insee.csv", "epci_melodi.csv", "epci_finances.csv", "epci_population_dgf.csv",
              "epci_integration.csv"):
        if (P / f).exists():
            codes = set(pd.read_csv(P / f, dtype={"code_geo": str}, usecols=["code_geo"])["code_geo"])
            part = len(codes & set(attr["siren"])) / n_epci
            (ok if part >= 0.99 else avert)(f"{f} : {part:.1%} des EPCI du référentiel retrouvés")

    for p in perim["perimetres"]:
        n = attr["perimetres"].str.split("|").map(lambda x: p["id"] in x).sum()
        (ok if n >= 20 else erreur)(f"périmètre « {p['libelle']} » : {n} EPCI (minimum 20)")
    for k in (k for k in perim["groupes_agglo"] if not k.startswith("_")):
        n = attr["groupes_agglo"].str.split("|").map(lambda x: k in x).sum()
        (ok if n >= 20 else erreur)(f"groupe agglo « {k} » : {n} EPCI (minimum 20)")


def controle_dechets():
    fs, fd = P / "epci_sinoe.csv", P / "epci_dechets_service.csv"
    if not (fs.exists() and fd.exists()):
        avert("données déchets absentes : lancer fetch_sinoe.py")
        return
    s = pd.read_csv(fs, dtype={"code_geo": str, "periode": str})
    serv = pd.read_csv(fd, dtype=str, keep_default_na=False)
    ref = pd.read_csv(P / "epci_ref.csv", dtype={"siren": str})
    w = s.pivot_table(index=["code_geo", "periode"], columns="id_mesure", values="valeur").reset_index()
    w = w[w.periode == serv.annee.iloc[0]]
    publie = w.dropna(subset=["SINOE.PERF_DMA_HG"])
    w = w.dropna(subset=["SINOE.T_DMA_HG"])   # tonnages retenus : EPCI collectant tout leur territoire

    # Identité : DMA hors gravats = OMR + collectes séparées + déchèterie hors gravats. Quelques
    # réponses à l'enquête comptent dans les DMA des flux non ventilés : signalé, non bloquant,
    # sauf si l'écart devient fréquent (changement de définition des colonnes ADEME).
    somme = w["SINOE.T_OMR"] + w["SINOE.T_CS"] + w["SINOE.T_DECH_HG"]
    ko = w[(somme - w["SINOE.T_DMA_HG"]).abs() > 0.01 * w["SINOE.T_DMA_HG"].clip(lower=1)]
    (erreur if len(ko) > 0.10 * len(w) else avert if len(ko) else ok)(
        f"DMA = OMR + collectes séparées + déchèterie, à 1 % près ({len(ko)} écarts sur {len(w)} EPCI, "
        f"bloquant au-delà de 10 %)")

    # Tonnages retenus : tonnage ÷ population de l'enquête redonne le ratio publié (règle de fetch_sinoe.py)
    kg = w["SINOE.T_DMA_HG"] / w["SINOE.POP_COLL"] * 1000
    ecart = (kg - w["SINOE.PERF_DMA_HG"]).abs() > 0.05 * w["SINOE.PERF_DMA_HG"]
    (erreur if ecart.sum() else ok)(f"tonnages retenus cohérents avec le ratio publié par l'ADEME, à 5 % près "
                                    f"({int(ecart.sum())} écarts sur {len(w)} EPCI)")
    hors = publie[(publie["SINOE.PERF_DMA_HG"] < 100) | (publie["SINOE.PERF_DMA_HG"] > 3000)]
    (avert if len(hors) else ok)(f"DMA publiés entre 100 et 3 000 kg/hab ({len(hors)} hors bornes sur {len(publie)})")

    ncpa = w[w.code_geo == "200065563"]
    if ncpa.empty:
        erreur("NCPA absente des données déchets")
    else:
        n = ncpa.iloc[0]
        dma, omr = n["SINOE.PERF_DMA_HG"], n["SINOE.PERF_OMR"]
        (ok if abs(dma - 973) < 5 and abs(omr - 330) < 5 else avert)(
            f"NCPA {serv.annee.iloc[0]} : DMA {dma:.0f} kg/hab (sinoe.org : 973), OMR {omr:.0f} kg/hab (330)")

    inconnus = set(serv.siren) - set(ref.siren)
    (erreur if inconnus else ok)(f"organisation du service : {len(serv)} EPCI, tous dans le référentiel")
    part = (serv.motif_exclusion == "").mean()
    (ok if part >= 0.55 else avert)(f"EPCI décrits par leurs propres données de collecte : {part:.0%}")


def main() -> int:
    print("Contrôles de cohérence")
    v = pd.read_csv(P / "valeurs_communes.csv", dtype={"code_geo": str, "scenario": str},
                    keep_default_na=False, na_values=[""])
    v["scenario"] = v["scenario"].fillna("")
    com = pd.read_csv(P / "communes.csv", dtype={"code_insee": str})
    t = table(v)

    # 1. Périmètre
    nc = v["code_geo"].nunique()
    (ok if nc == NB_COMMUNES else erreur)(f"{nc} communes dans les valeurs (attendu {NB_COMMUNES})")

    # 2. Identités comptables
    controle_somme(t, "I039", ["I040", "I041", "I042"], "Parc : I039 = RP + RS + vacants")
    controle_somme(t, "I390", ["I392", "I394", "I396"], "Places-lits : I390 = VV + RT + AJ")
    controle_somme(t, "I388", ["I391", "I393", "I395"], "Établissements : I388 = VV + RT + AJ")

    # 3. Conventions d'échelle des pourcentages (garde-fou contre un changement silencieux)
    for ind in sorted(FRACTION):
        s = v.loc[v.id_indicateur == ind, "valeur"]
        if len(s) and (s.max() > 1.0001 or s.min() < 0):
            erreur(f"{ind} devrait être une fraction 0-1, valeurs entre {s.min()} et {s.max()}")
    for ind in sorted(POURCENT):
        s = v.loc[v.id_indicateur == ind, "valeur"]
        if len(s) and s.abs().max() <= 1.0001:
            avert(f"{ind} est censé être en % 0-100 mais toutes ses valeurs sont ≤ 1")
    ok("conventions d'échelle des pourcentages")

    # 4. Référentiel communal et superficies
    sans_surface = com[com["superficie_km2"].isna()]["code_insee"].tolist()
    if sans_surface:
        erreur(f"superficie manquante : {sans_surface}")
    else:
        ok("superficie renseignée pour toutes les communes")

    # 5. Contours : rattachement au code INSEE
    gj = json.loads((P / "communes_simpl.geojson").read_text(encoding="utf-8"))
    codes_geo = {f["properties"]["code_insee"] for f in gj["features"]}
    codes_val = set(v["code_geo"])
    if codes_geo != codes_val:
        erreur(f"contours / valeurs non concordants : {sorted(codes_geo ^ codes_val)}")
    else:
        ok("contours rattachés aux 38 communes")

    # 6. Plausibilité démographique : saut annuel > 20 % sur une commune de plus de 500 habitants
    pop = v[v.id_indicateur == "I001"].pivot_table(index="code_geo", columns="annee", values="valeur")
    sauts = []
    for c, ligne in pop.iterrows():
        prec = None
        for a, x in ligne.dropna().items():
            if prec and prec > 500 and abs(x / prec - 1) > 0.20:
                sauts.append(f"{c} {a}")
            prec = x
    if sauts:
        avert(f"variation de population > 20 % en un an : {sauts}")
    else:
        ok("aucune variation démographique annuelle aberrante")

    # 7. Indicateurs déclarés mais vides
    ind = pd.read_csv(P / "indicateurs.csv")
    vides = sorted(set(ind["id_indicateur"]) & {f"I{n:03d}" for n in range(397, 402)} - set(v["id_indicateur"]))
    if vides:
        avert(f"indicateurs déclarés sans aucune valeur : {', '.join(vides)}")

    # 8. Base EPCI (facultative tant que fetch_insee.py n'a pas tourné)
    fe = P / "epci_insee.csv"
    if fe.exists():
        e = pd.read_csv(fe, dtype={"code_geo": str}, nrows=5_000_000)
        n_epci = e["code_geo"].nunique()
        (ok if n_epci > 1200 else avert)(f"base EPCI INSEE : {n_epci} EPCI")
        if "200065563" not in set(e["code_geo"]):
            erreur("NCPA (200065563) absente de la base EPCI INSEE")

    # 9. Base de comparaison inter-EPCI (build_epci.py)
    controle_comparaison(t)

    # 10. Déchets (fetch_sinoe.py)
    controle_dechets()

    print(f"\n{len(erreurs)} erreur(s), {len(avertissements)} avertissement(s)")
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
