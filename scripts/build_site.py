"""
Assemble le tableau de bord en UN fichier HTML autonome : dist/index.html.

Ce même fichier est publié sur GitHub Pages et peut être téléchargé pour un usage
hors connexion (seuls les fonds de carte demandent internet).

Entrées : src/index.template.html, src/js/*.js (ordre alphabétique),
          vendor/ (MapLibre), data/processed/*.csv et *.geojson (dont pyramide_ages.csv),
          data/config/ (ratios et périmètres de la comparaison inter-EPCI)
Sortie  : dist/index.html

Usage : python scripts/build_site.py
"""
from datetime import datetime, timezone
from pathlib import Path
import json
import os
import re
import subprocess
import sys

import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
P = RACINE / "data" / "processed"
SRC = RACINE / "src"
VENDOR = RACINE / "vendor"
DIST = RACINE / "dist"
VERSION_MAPLIBRE = "5.24.2"
MAPLIBRE = f"maplibre-gl-{VERSION_MAPLIBRE}"


def sans_cadratin(texte: str) -> str:
    """Les libellés du classeur séparent parfois deux termes par un tiret cadratin : on affiche « : »."""
    return re.sub(r"\s*—\s*", " : ", texte) if isinstance(texte, str) else texte


def donnees_communales() -> tuple[dict, dict]:
    """Reconstitue la structure attendue par le moteur JS à partir des CSV longs."""
    v = pd.read_csv(P / "valeurs_communes.csv", dtype={"code_geo": str, "scenario": str},
                    keep_default_na=False, na_values=[""])
    v["scenario"] = v["scenario"].fillna("")
    ind = pd.read_csv(P / "indicateurs.csv")
    com = pd.read_csv(P / "communes.csv", dtype={"code_insee": str})
    src = pd.read_csv(P / "sources.csv")

    series = {}
    for (i, sc), grp in v.groupby(["id_indicateur", "scenario"]):
        cle = i if not sc else f"{i}::{sc}"
        series[cle] = {c: {str(int(a)): round(float(x), 4) for a, x in zip(g.annee, g.valeur)}
                       for c, g in grp.groupby("code_geo")}

    utilises = set(v["id_indicateur"])
    indicateurs = {r.id_indicateur: {"l": sans_cadratin(r.libelle_indicateur), "u": r.unite, "t": r.thematique,
                                     "s": r.sous_theme, "src": r.code_source}
                   for r in ind.itertuples() if r.id_indicateur in utilises}
    sources_utilisees = set(v["code_source"])
    sources = {r.code_source: {"s": r.source, "p": r.producteur, "url": r.adresse}
               for r in src.itertuples() if r.code_source in sources_utilisees}

    return {
        "communes": dict(zip(com.code_insee, com.nom_commune)),
        "indicateurs": indicateurs,
        "series": series,
        "sources": sources,
        "annees": sorted(int(a) for a in v["annee"].unique()),
        "nb_valeurs": len(v),
        "epci": revenus_epci(),
    }, {r.code_insee: r.superficie_km2 for r in com.itertuples() if pd.notna(r.superficie_km2)}


def revenus_epci() -> dict:
    """Valeurs publiées pour NCPA, sans reconstitution à partir des communes."""
    fichier = P / "epci_insee.csv"
    if not fichier.exists():
        return {}
    e = pd.read_csv(fichier, dtype={"code_geo": str})
    correspondance = {"DS_FILOSOFI_CC.MED_SL": "I073", "DS_FILOSOFI_CC.PR_MD60": "I075"}
    e = e[(e.code_geo == "200065563") & (e.niveau_geo == "EPCI")
          & e.id_mesure.isin(correspondance)]
    if e.duplicated(["id_mesure", "periode"]).any():
        raise ValueError("Plusieurs valeurs INSEE pour un même revenu EPCI / millésime")
    meta = json.loads((P / "epci_insee_meta.json").read_text(encoding="utf-8"))
    resultat = {}
    for r in e.itertuples():
        if pd.notna(r.valeur):
            resultat.setdefault(correspondance[r.id_mesure], {})[str(int(r.periode))] = {
                "v": float(r.valeur), "source": meta["source"],
                "extraction": meta["date_extraction"], "mesure": r.id_mesure,
            }
    return resultat


def comparaison_epci() -> dict:
    """Ratios de tous les EPCI pour les onglets « Se situer » et « Jumeaux » (build_epci.py)."""
    fc, fa = P / "epci_comparaison.csv", P / "epci_attributs.csv"
    if not (fc.exists() and fa.exists()):
        return {}
    conf = RACINE / "data" / "config"
    ratios = pd.read_csv(conf / "comparaison.csv", dtype=str)
    perim = json.loads((conf / "perimetres.json").read_text(encoding="utf-8"))
    comp = pd.read_csv(fc, dtype={"siren": str})
    attr = pd.read_csv(fa, dtype={"siren": str, "departement": str}, keep_default_na=False)
    meta = json.loads((P / "epci_insee_meta.json").read_text(encoding="utf-8"))
    def extraction(nom):
        f = P / nom
        return json.loads(f.read_text(encoding="utf-8"))["date_extraction"] if f.exists() else ""

    ofgl = "https://data.ofgl.fr/explore/dataset/ofgl-base-gfp-consolidee/"
    sources = {
        "insee": {"l": "INSEE, comparateur de territoires", "url": "https://www.insee.fr/fr/statistiques/2521169",
                  "fichier": meta["source"], "extraction": meta["date_extraction"]},
        "melodi": {"l": "INSEE, Melodi (recensement, BPE, hébergement touristique)",
                   "url": "https://api.insee.fr/melodi", "fichier": "https://api.insee.fr/melodi/data",
                   "extraction": extraction("epci_melodi_meta.json")},
        "ofgl": {"l": "OFGL, comptes consolidés, comptes des ensembles intercommunaux et critères des dotations", "url": ofgl,
                 "fichier": ofgl, "extraction": extraction("epci_finances_meta.json")},
        "sinoe": {"l": "ADEME, SINOE® Déchets (enquête Collecte, matrices des coûts)",
                  "url": "https://data.ademe.fr/datasets?q=sinoe",
                  "fichier": "https://data.ademe.fr/data-fair/api/v1/datasets",
                  "extraction": extraction("epci_sinoe_meta.json")},
    }

    def source_de(num):
        prefixe = num.split(".")[0]
        return ({"OFGL": "ofgl", "SINOE": "sinoe", "MELODI": "melodi", "BPE": "melodi"}).get(prefixe, "insee")
    ids = list(ratios["id"])
    periodes = comp.groupby("id_ratio")["periode"].first().to_dict()
    valeurs = comp.pivot(index="siren", columns="id_ratio", values="valeur")
    service = organisation_dechets()
    epci = {}
    for a in attr.itertuples():
        ligne = valeurs.loc[a.siren] if a.siren in valeurs.index else None
        v = [None if ligne is None or pd.isna(ligne.get(k)) else round(float(ligne[k]), 4) for k in ids]
        if all(x is None for x in v):
            continue
        epci[a.siren] = {"n": a.nom, "nat": a.nature, "pop": int(a.population) if a.population else None,
                         "dep": a.departement, "lit": int(a.nb_communes_littoral),
                         "p": [x for x in a.perimetres.split("|") if x],
                         "g": [x for x in a.groupes_agglo.split("|") if x], "v": v}
        if a.siren in service:
            epci[a.siren]["ds"] = service[a.siren]
    return {
        "ncpa": "200065563",
        "source": meta["source"], "extraction": meta["date_extraction"], "sources": sources,
        "ratios": [{"id": r.id, "l": r.libelle, "c": r.court, "t": r.theme, "u": r.unite,
                    "d": int(r.decimales), "log": r.echelle == "log", "per": periodes.get(r.id, ""),
                    "src": source_de(r.num.split("|")[0].split("*")[-1])}
                   for r in ratios.itertuples()],
        "perimetres": [{"id": p["id"], "l": p["libelle"], "desc": p.get("description", "")}
                       for p in perim["perimetres"]],
        "groupes": {k: g["libelle"] for k, g in perim["groupes_agglo"].items() if not k.startswith("_")},
        "epci": epci,
    }


def organisation_dechets() -> dict:
    """Organisation du service déchets de chaque EPCI (fetch_sinoe.py), en clés courtes.
    k = population de l'enquête ÷ population DGF : passe un ratio par habitant au ratio par habitant DGF."""
    f = P / "epci_dechets_service.csv"
    if not f.exists():
        return {}
    s = pd.read_csv(f, dtype=str, keep_default_na=False)
    mesures = pd.concat([pd.read_csv(P / n, dtype={"code_geo": str, "periode": str})
                         for n in ("epci_sinoe.csv", "epci_population_dgf.csv") if (P / n).exists()])
    annee = s.annee.iloc[0] if len(s) else ""
    pop = mesures[mesures.periode == annee].pivot_table(index="code_geo", columns="id_mesure", values="valeur")
    k = (pop["SINOE.POP_COLL"] / pop["DGF.POP"]).dropna() if {"SINOE.POP_COLL", "DGF.POP"} <= set(pop.columns) else {}
    out = {}
    for r in s.itertuples():
        d = {"c": r.collecte, "cp": r.collecte_par, "cs": r.collecte_separee, "dech": r.decheterie, "t": r.traitement, "tp": r.traitement_par,
             "ty": r.typologie_ademe, "pl": r.plpdma, "f": r.financement, "x": r.motif_exclusion}
        d = {c: v for c, v in d.items() if v}
        if r.siren in k:
            d["k"] = round(float(k[r.siren]), 5)
        out[r.siren] = d
    return out


def pyramide_ages() -> dict:
    """Pyramide des âges (fetch_pyramide.py) en tranches de 5 ans : 0-4 … 95-99, puis 100 ans ou plus.
    Âge par âge, une petite commune donne une pyramide en dents de scie illisible.
    md = âge médian calculé sur les âges révolus (interpolé dans l'année d'âge)."""
    f = P / "pyramide_ages.csv"
    if not f.exists():
        return {}
    d = pd.read_csv(f, dtype={"code_geo": str})
    meta = json.loads((P / "pyramide_ages_meta.json").read_text(encoding="utf-8"))
    d["tranche"] = (d["age"] // 5).clip(upper=20)
    territoires = {}
    for code, g in d.groupby("code_geo"):
        t = g.pivot_table(index="tranche", columns="sexe", values="valeur", aggfunc="sum").reindex(range(21), fill_value=0)
        par_age = g.groupby("age")["valeur"].sum().sort_index()
        cumul, moitie, md = 0.0, par_age.sum() / 2, None
        for age, v in par_age.items():
            if cumul + v >= moitie:
                md = round(age + (moitie - cumul) / v, 1) if v else float(age)
                break
            cumul += v
        territoires[code] = {"F": [round(float(x), 1) for x in t["F"]],
                             "M": [round(float(x), 1) for x in t["M"]], "md": md}
    return {"periode": meta["periode"], "source": meta["source"], "extraction": meta["date_extraction"],
            "ncpa": "200065563", "t": territoires}


def contours(nom: str) -> str:
    """Contours simplifiés (fetch_contours_epci.py), embarqués tels quels ; null si absents."""
    f = P / nom
    return f.read_text(encoding="utf-8").replace("</", "<\\/") if f.exists() else "null"


def info_construction() -> dict:
    sha = os.environ.get("GITHUB_SHA")
    if not sha:
        try:
            sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=RACINE, capture_output=True,
                                 text=True, check=True).stdout.strip()
        except Exception:
            sha = "local"
    return {"date": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "version": sha[:7]}


def js(obj) -> str:
    # « </ » neutralisé : une chaîne de données ne peut pas refermer la balise <script>
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def main() -> int:
    gabarit = (SRC / "index.template.html").read_text(encoding="utf-8")
    for marqueur in ("<!-- @@VENDOR_CSS@@ -->", "<!-- @@SCRIPTS@@ -->"):
        if marqueur not in gabarit:
            print(f"ERREUR : marqueur {marqueur} absent du gabarit")
            return 1

    data, superficies = donnees_communales()
    geo = json.loads((P / "communes_simpl.geojson").read_text(encoding="utf-8"))
    build = info_construction()

    css_vendor = (VENDOR / f"{MAPLIBRE}.css").read_text(encoding="utf-8")
    js_vendor = (VENDOR / f"{MAPLIBRE}.js").read_text(encoding="utf-8")
    modules = sorted((SRC / "js").glob("[0-9]*.js"))
    app = "\n".join(m.read_text(encoding="utf-8") for m in modules)

    scripts = (
        f"<script>\n/* MapLibre GL JS {VERSION_MAPLIBRE}, BSD-3-Clause */\n{js_vendor}\n</script>\n"
        "<script>\n"
        f"const DATA = {js(data)};\n"
        f"const GEO_NCPA = {js(geo)};\n"
        f"const SUPERFICIES = {js(superficies)};\n"
        f"const EPCI = {js(comparaison_epci())};\n"
        f"const PYRAMIDE = {js(pyramide_ages())};\n"
        f"const GEO_EPCI = {contours('epci_contours.geojson')};\n"
        f"const GEO_REGIONS = {contours('regions_contours.geojson')};\n"
        f"const BUILD = {js(build)};\n"
        "</script>\n"
        f"<script>\n{app}\n"
        "document.getElementById('build-info').textContent = "
        "`Version ${BUILD.version} · construite le ${BUILD.date} · YM`;\n"
        "</script>"
    )
    html = (gabarit
            .replace("<!-- @@VENDOR_CSS@@ -->", f"<style>\n/* MapLibre GL JS {VERSION_MAPLIBRE} */\n{css_vendor}\n</style>")
            .replace("<!-- @@SCRIPTS@@ -->", scripts))

    DIST.mkdir(exist_ok=True)
    (DIST / "index.html").write_text(html, encoding="utf-8")
    print(f"dist/index.html : {len(html.encode()) / 1024:.0f} Ko, {len(modules)} modules, version {build['version']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
