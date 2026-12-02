"""
Déchets ménagers et assimilés des EPCI — ADEME, SINOE® Déchets (données publiques).

Source : portail data.ademe.fr (API data-fair, sans clé), jeux issus de l'enquête Collecte de l'ADEME
         et des matrices des coûts. L'enquête est exhaustive les années impaires : le millésime
         de collecte est fixé à ANNEE_COLLECTE, celui des coûts à ANNEE_COUTS (dernier publié pour NCPA).

Rattachement à l'EPCI. SINOE décrit des « acteurs » (EPCI, syndicats, communes) qui exercent tout ou
partie des compétences déchets. Un EPCI n'est décrit par ses propres tonnages que s'il exerce
lui-même la collecte des OMR et que la population couverte par l'enquête correspond à la sienne
(TOLERANCE_POP). Sinon aucune valeur n'est retenue : la collecte est rattachée, pour l'affichage,
à l'acteur qui la réalise pour la majorité de la population de ses communes (syndicat le plus souvent).
Rien n'est imputé.

Deux familles de ratios. Les kg par habitant publiés par l'ADEME (PERF_*) rapportent chaque flux à
la population effectivement desservie par ce flux : ce sont les valeurs de sinoe.org. Les tonnages
(T_*), qui servent aux ratios par habitant DGF, ne sont retenus que si l'EPCI collecte l'ensemble de
son territoire, c'est-à-dire si tonnage DMA ÷ population de l'enquête redonne le ratio publié
(TOLERANCE_COMPLET) ; sinon une partie de la collecte relève d'un autre acteur et le ratio DGF
serait faux. Un total (DMA) n'a de sens que si l'EPCI exerce aussi la collecte séparée et les
déchèteries : sinon seuls les flux qu'il gère sont retenus (FLUX_COMPETENCE).

Sorties (data/processed/)
  - epci_sinoe.csv           format long (schéma de epci_finances.csv) : tonnages, populations,
                             déchèteries et coût aidé HT, pour les EPCI qui exercent la collecte
  - epci_dechets_service.csv 1 ligne par EPCI : organisation du service (compétences, opérateurs,
                             typologie ADEME, PLPDMA, financement, motif d'exclusion)
  - epci_sinoe_meta.json     date d'extraction et millésimes

Usage : python scripts/fetch_sinoe.py
"""
from datetime import date
from pathlib import Path
import json
import sys

import pandas as pd
import requests

API = "https://data.ademe.fr/data-fair/api/v1/datasets"
JEUX = {
    "competences": "pljxb0la63vv9iyp5848xioa",   # Compétences des acteurs par année
    "acteurs": "34yfa-k9q2kzkmsw8j6l42-5",       # Indicateurs ACTEUR (typologie, population)
    "tonnages": "zn-zvnx0pwxl6ovla7u1bx-9",      # Indicateurs COLLECTE – Tonnage des flux
    "performances": "k9lr0llpdxbho37mz43fmrud",  # Indicateurs COLLECTE – Performance (contrôle)
    "spgd": "qntds3l7exvetwwcmmjm4pqj",          # Indicateurs COLLECTE – Informations SPGD
    "adhesions": "jiz2t7olavio284e3ddwrup6",     # Liste des adhésions par année
    "plpdma": "yl68b1w1ojc5nyrrn0hztydm",        # Structures engagées dans un PLPDMA
    "questions": "kz8w0f5u-qm8eg1-ug4ug-i6",     # Questions complémentaires des acteurs
    "couts": "kz8ay90uicq6818n6b9mmsvg",         # Coûts de synthèse des matrices
}
PAGE_DATASET = "https://data.ademe.fr/datasets/"
ANNEE_COLLECTE = 2023
ANNEE_COUTS = 2022
TOLERANCE_POP = (0.90, 1.15)   # population SINOE (totale) / population municipale de l'EPCI
TOLERANCE_COMPLET = 0.05       # écart admis entre tonnage DMA ÷ population et ratio DMA publié
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed"
SIREN_NCPA = "200065563"

# mesure -> colonne du jeu « Tonnage des flux » (hors gravats sauf mention)
TONNAGES = {
    "T_DMA_HG": "tonnage_dma_hg",
    "T_OMR": "tonnage_omr_hg",
    "T_CS_MEN": "tonnage_cs_men_hg",
    "T_CS_ENT": "tonnage_cs_ent_hg",
    "T_CS_COLLECT": "tonnage_cs_collect_hg",
    "T_VERRE": "tonnage_verre_hg",
    "T_EMBPAP": "tonnage_papier_hg",
    "T_DECH_HG": "tonnage_dech_hg",
}
# mesure -> colonne du jeu « Performance » (kg/hab publiés, hors gravats)
PERFORMANCES = {
    "PERF_DMA_HG": "perf_dma_hg",
    "PERF_OMR": "perf_omr_hg",
    "PERF_CS_MEN": "perf_cs_men_hg",
    "PERF_VERRE": "perf_verre_hg",
    "PERF_EMBPAP": "perf_papier_hg",
    "PERF_DECH_HG": "perf_dech_hg",
}
# compétences nécessaires pour retenir une mesure (le total DMA les demande toutes)
FLUX_COMPETENCE = {
    "PERF_DMA_HG": ("cs", "dech"), "PERF_CS_MEN": ("cs",), "PERF_VERRE": ("cs",), "PERF_EMBPAP": ("cs",),
    "PERF_DECH_HG": ("dech",), "T_DMA_HG": ("cs", "dech"),
}
FINANCEMENTS = ["TEOM", "TEOM incitative", "REOM classique", "REOM incitative", "Budget général",
                "Contribution des collectivités", "Redevance spéciale"]

S = requests.Session()
S.headers["User-Agent"] = "observatoire-ncpa (GitHub Actions)"


def lignes(jeu: str, qs: str, champs: list[str]) -> pd.DataFrame:
    """Toutes les lignes d'un jeu filtré, en suivant la pagination de l'API."""
    url, morceaux = f"{API}/{JEUX[jeu]}/lines", []
    params = {"size": 10000, "select": ",".join(champs), **({"qs": qs} if qs else {})}
    while url:
        r = S.get(url, params=params, timeout=300)
        r.raise_for_status()
        d = r.json()
        morceaux += d.get("results", [])
        url, params = d.get("next"), None
    t = pd.DataFrame(morceaux, columns=champs)
    print(f"  {jeu:<13} {len(t):>7} lignes")
    return t


def code(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s, errors="coerce").astype("Int64").astype(str)


def operateur_majoritaire(adh: pd.DataFrame, exercent: set, drapeau: str, membres: pd.DataFrame) -> pd.DataFrame:
    """Pour chaque EPCI : l'acteur qui exerce la compétence pour la plus grande part de sa population."""
    a = adh[adh[drapeau] & adh.code_acteur.isin(exercent)][["code_commune", "code_acteur"]].drop_duplicates()
    m = membres.merge(a, left_on="code_insee", right_on="code_commune", how="inner")
    if m.empty:
        return pd.DataFrame(columns=["siren_epci", "code_acteur", "part"])
    pop = m.groupby(["siren_epci", "code_acteur"])["population_municipale"].sum().reset_index()
    tot = membres.groupby("siren_epci")["population_municipale"].sum()
    pop["part"] = pop.population_municipale / pop.siren_epci.map(tot)
    return pop.sort_values("part", ascending=False).drop_duplicates("siren_epci")[["siren_epci", "code_acteur", "part"]]


def main() -> int:
    print(f"Déchets des EPCI (ADEME SINOE, collecte {ANNEE_COLLECTE}, coûts {ANNEE_COUTS})")
    ref = pd.read_csv(OUT / "epci_ref.csv", dtype={"siren": str})
    membres = pd.read_csv(OUT / "epci_membres.csv", dtype={"siren_epci": str, "code_insee": str})
    membres["population_municipale"] = pd.to_numeric(membres.population_municipale, errors="coerce").fillna(0)
    a = f"annee:{ANNEE_COLLECTE}"

    comp = lignes("competences", a, ["code_acteur", "libelle_acteur", "libelle_type_acteur", "siret",
                                     "libelle_competence", "exerce"])
    act = lignes("acteurs", a, ["code_acteur", "typa1", "pop_adh_coll"])
    ton = lignes("tonnages", a, ["code_acteur"] + list(TONNAGES.values()))
    perf = lignes("performances", a, ["code_acteur"] + list(PERFORMANCES.values()))
    spgd = lignes("spgd", a, ["code_acteur", "d1"])
    adh = lignes("adhesions", a, ["code_acteur", "code_commune_adherente", "adherente_collecte", "adherente_traitement"])
    plp = lignes("plpdma", "", ["annee", "code_acteur", "statut_plpdma"])
    qst = lignes("questions", f"{a} AND code_groupe:ACTF_FIN1", ["code_acteur", "libelle_question", "reponse"])
    cou = lignes("couts", f'annee:{ANNEE_COUTS} AND code_colonne:C0002 AND colonne_synthese:"Coût aidé HT"',
                 ["code_organisme", "cout", "tonnage", "population", "statut"])

    if comp.empty or ton.empty:
        print("ERREUR : jeux SINOE vides ou inaccessibles")
        return 1
    for t, c in [(comp, "code_acteur"), (act, "code_acteur"), (ton, "code_acteur"), (perf, "code_acteur"),
                 (spgd, "code_acteur"), (adh, "code_acteur"), (plp, "code_acteur"), (qst, "code_acteur"),
                 (cou, "code_organisme")]:
        t[c] = code(t[c])
    adh["code_commune"] = (adh.code_commune_adherente.astype(str).str.replace(r"\.0$", "", regex=True)
                         .str.zfill(5))
    for c in ("adherente_collecte", "adherente_traitement"):
        adh[c] = adh[c].astype(str).str.lower().isin(["true", "1"])
    comp["exerce"] = comp.exerce.astype(str).str.lower().isin(["true", "1"])
    comp["siren"] = comp.siret.astype(str).str[:9]

    noms = comp.drop_duplicates("code_acteur").set_index("code_acteur")["libelle_acteur"]
    siren_acteur = comp.drop_duplicates("code_acteur").set_index("code_acteur")["siren"]
    exerce = lambda lib: set(comp[(comp.libelle_competence == lib) & comp.exerce].code_acteur)
    ex_omr, ex_cs, ex_dech, ex_trait = (exerce("Collecte OMR"), exerce("Collecte séparée"),
                                        exerce("Déchèterie"), exerce("Traitement"))
    acteur_epci = (comp[comp.siren.isin(ref.siren)].drop_duplicates("siren").set_index("siren")["code_acteur"])

    op_coll = operateur_majoritaire(adh, ex_omr, "adherente_collecte", membres).set_index("siren_epci")
    op_trait = operateur_majoritaire(adh, ex_trait, "adherente_traitement", membres).set_index("siren_epci")
    act = act.drop_duplicates("code_acteur").set_index("code_acteur")
    pop_coll = pd.to_numeric(act.pop_adh_coll, errors="coerce")
    plp = plp.sort_values("annee").drop_duplicates("code_acteur", keep="last").set_index("code_acteur")["statut_plpdma"]
    oui = qst[qst.reponse.astype(str).str.strip().str.lower() == "oui"]
    financement = (oui[oui.libelle_question.isin(FINANCEMENTS)]
                   .assign(o=lambda d: d.libelle_question.map(FINANCEMENTS.index))
                   .sort_values("o").groupby("code_acteur")["libelle_question"].agg(" + ".join))
    cou = cou[cou.statut.astype(str).str.upper() == "VALIDE"].drop_duplicates("code_organisme").set_index("code_organisme")

    def nom_op(o):
        return "" if o is None else str(noms.get(o, f"acteur SINOE {o}"))

    service, mesures = [], []
    pop_epci = ref.set_index("siren")["population_municipale"]
    for s in ref.siren:
        ca = acteur_epci.get(s)
        oc = op_coll.code_acteur.get(s)
        ot = op_trait.code_acteur.get(s)
        exerce_coll = ca is not None and ca in ex_omr
        if exerce_coll:
            collecte, collecte_par = "exercee", ""
        elif oc is not None:
            collecte, collecte_par = ("exercee", "") if siren_acteur.get(oc) == s else ("syndicat", nom_op(oc))
        else:
            collecte, collecte_par = "inconnue", ""
        if ca is not None and ca in ex_trait:
            traitement, traitement_par = "exercee", ""
        elif ot is not None:
            traitement, traitement_par = "syndicat", nom_op(ot)
        else:
            traitement, traitement_par = "inconnue", ""
        motif = ""
        pc = pop_coll.get(ca) if exerce_coll else None
        if collecte == "syndicat":
            motif = "collecte non exercée par l'EPCI"
        elif collecte == "inconnue":
            motif = "aucune information sur la collecte"
        elif not exerce_coll or ca not in set(ton.code_acteur):
            motif = "EPCI absent des résultats de l'enquête Collecte"
        elif pc is None or pd.isna(pc) or not pop_epci.get(s):
            motif = "population collecte non renseignée"
        elif not (TOLERANCE_POP[0] <= pc / pop_epci[s] <= TOLERANCE_POP[1]):
            motif = f"périmètre de collecte différent de l'EPCI ({pc / pop_epci[s]:.0%} de sa population)"
        service.append({
            "siren": s, "annee": ANNEE_COLLECTE, "code_acteur": ca or "",
            "collecte": collecte, "collecte_par": collecte_par,
            "collecte_separee": "exercee" if ca in ex_cs else ("" if ca is None else "non exercee"),
            "decheterie": "exercee" if ca in ex_dech else ("" if ca is None else "non exercee"),
            "traitement": traitement, "traitement_par": traitement_par,
            "typologie_ademe": act.typa1.get(ca, "") if ca is not None else "",
            "plpdma": plp.get(ca, "") if ca is not None else "",
            "financement": financement.get(ca, "") if ca is not None else "",
            "motif_exclusion": motif, "tonnages_complets": "",
        })
        if motif:
            continue
        mesures.append((s, "SINOE.POP_COLL", ANNEE_COLLECTE, float(pc)))
        p = perf[perf.code_acteur == ca]
        pv = {m: pd.to_numeric(p.iloc[0][col], errors="coerce") if len(p) else float("nan")
              for m, col in PERFORMANCES.items()}
        a_comp = {"cs": ca in ex_cs, "dech": ca in ex_dech}
        garde = lambda m: all(a_comp[c] for c in FLUX_COMPETENCE.get(m, ()))
        for m, v in pv.items():
            if pd.notna(v) and garde(m):
                mesures.append((s, f"SINOE.{m}", ANNEE_COLLECTE, float(v)))
        t = ton[ton.code_acteur == ca].iloc[0]

        def couvre(tonnage, perf_pub):
            """Le tonnage rapporté à la population de l'enquête redonne-t-il le ratio publié ?"""
            v = pd.to_numeric(t[TONNAGES[tonnage]], errors="coerce")
            ref_pub = pv[perf_pub]
            return bool(pd.notna(v) and pd.notna(ref_pub) and ref_pub > 0
                        and abs(v / pc * 1000 / ref_pub - 1) <= TOLERANCE_COMPLET)
        complet = garde("T_DMA_HG") and couvre("T_DMA_HG", "PERF_DMA_HG")
        # les OMR seules peuvent couvrir tout le territoire même si les déchèteries relèvent d'un syndicat
        if complet or couvre("T_OMR", "PERF_OMR"):
            mesures.append((s, "SINOE.T_OMR", ANNEE_COLLECTE, float(t[TONNAGES["T_OMR"]])))
        service[-1]["tonnages_complets"] = "oui" if complet else "non"
        if complet:
            for m, col in TONNAGES.items():
                v = pd.to_numeric(t[col], errors="coerce")
                if pd.notna(v) and m != "T_OMR":
                    mesures.append((s, f"SINOE.{m}", ANNEE_COLLECTE, float(v)))
            cs = [pd.to_numeric(t[TONNAGES[k]], errors="coerce") for k in ("T_CS_MEN", "T_CS_ENT", "T_CS_COLLECT")]
            if pd.notna(cs[0]):
                mesures.append((s, "SINOE.T_CS", ANNEE_COLLECTE, float(sum(x for x in cs if pd.notna(x)))))
        d = spgd[spgd.code_acteur == ca]
        if ca in ex_dech and len(d) and pd.notna(pd.to_numeric(d.iloc[0].d1, errors="coerce")):
            mesures.append((s, "SINOE.NB_DECH", ANNEE_COLLECTE, float(d.iloc[0].d1)))
        if ca in cou.index:
            c = cou.loc[ca]
            pcout = pd.to_numeric(c.population, errors="coerce")
            if pd.notna(pcout) and TOLERANCE_POP[0] <= pcout / pop_epci[s] <= TOLERANCE_POP[1]:
                for m, v in (("COUT_AIDE_HT", c.cout), ("T_COUT", c.tonnage), ("POP_COUT", pcout)):
                    v = pd.to_numeric(v, errors="coerce")
                    if pd.notna(v):
                        mesures.append((s, f"SINOE.{m}", ANNEE_COUTS, float(v)))

    serv = pd.DataFrame(service).sort_values("siren")
    out = (pd.DataFrame(mesures, columns=["code_geo", "id_mesure", "periode", "valeur"])
             .assign(niveau_geo="EPCI", statut_obs="", statut_conf="")
             [["code_geo", "niveau_geo", "id_mesure", "periode", "valeur", "statut_obs", "statut_conf"]]
             .sort_values(["id_mesure", "periode", "code_geo"]))
    if out.duplicated(["code_geo", "id_mesure", "periode"]).any():
        print("ERREUR : plusieurs valeurs pour un même EPCI, mesure et année")
        return 1
    ncpa = serv[serv.siren == SIREN_NCPA]
    if ncpa.empty or ncpa.iloc[0].motif_exclusion:
        print(f"ERREUR : NCPA sans données de collecte ({'' if ncpa.empty else ncpa.iloc[0].motif_exclusion})")
        return 1

    OUT.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT / "epci_sinoe.csv", index=False, lineterminator="\n")
    serv.to_csv(OUT / "epci_dechets_service.csv", index=False, lineterminator="\n")
    meta = OUT / "epci_sinoe_meta.json"
    ancien = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
    if ancien.get("nb_lignes") != len(out) or not ancien.get("date_extraction"):
        meta.write_text(json.dumps({"source": PAGE_DATASET + JEUX["tonnages"],
                                    "date_extraction": date.today().isoformat(), "nb_lignes": int(len(out)),
                                    "annee_collecte": ANNEE_COLLECTE, "annee_couts": ANNEE_COUTS},
                                   ensure_ascii=False, indent=2), encoding="utf-8")

    n = len(serv)
    print(f"  collecte : {(serv.collecte == 'exercee').sum()} EPCI l'exercent, "
          f"{(serv.collecte == 'syndicat').sum()} la confient à un autre acteur, "
          f"{(serv.collecte == 'inconnue').sum()} sans information, sur {n}")
    print(f"  EPCI décrits : {(serv.motif_exclusion == '').sum()}, "
          f"{(serv.tonnages_complets == 'oui').sum()} avec des tonnages couvrant tout le territoire (ratios DGF)")
    print(serv.motif_exclusion.str.replace(r" \(.*", "", regex=True).value_counts().to_string())
    print(f"  epci_sinoe.csv  {len(out)} lignes, {out.id_mesure.nunique()} mesures")
    r = ncpa.iloc[0]
    print(f"  NCPA : collecte {r.collecte}, traitement {r.traitement} {r.traitement_par}, "
          f"typologie « {r.typologie_ademe} », PLPDMA « {r.plpdma} », financement « {r.financement} »")
    return 0


if __name__ == "__main__":
    sys.exit(main())
