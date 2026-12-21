"""
Date d'extraction affichée sur le site : elle doit changer dès qu'une valeur change,
et rester stable quand la source republie le même contenu.

Usage : python -m unittest discover -s tests
"""
from pathlib import Path
from unittest import mock
import contextlib
import io
import json
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import fetch_ofgl  # noqa: E402

NCPA = fetch_ofgl.SIREN_NCPA
ANCIENNE = "2020-01-01"


def reponses(drf=1000.0, pop=50000, cif=0.4):
    """Double de l'API OFGL : une ligne NCPA par mesure, valeurs réglables."""
    def get(url, params=None, **_):
        if fetch_ofgl.JEU in url:
            lignes = ["exer;siren;agregat;euros_par_habitant"] + [
                f"2024;{NCPA};{a};{drf if c == 'DRF' else 10.0}" for c, a in fetch_ofgl.AGREGATS.items()]
        elif "dotations-communes" in url:
            lignes = ["exercice;siren_epci;valeur", f"2024;{NCPA};{pop}"]
        elif "ofgl-base-ei" in url:
            lignes = ["exer;siren;agregat;montant_gfp;montant_communes;euros_par_habitant"] + [
                f"2024;{NCPA};{a};1;2;3" for a in fetch_ofgl.AGREGATS_EI]
        else:
            jeu = next(j for j in fetch_ofgl.CRITERES if j in url)
            lignes = ["exercice;siren;variable;valeur"] + [
                f"2024;{NCPA};{v};{cif if c == 'CIF' else 5}" for v, c in fetch_ofgl.CRITERES[jeu].items()]
        r = mock.Mock(content="\n".join(lignes).encode("utf-8"))
        r.raise_for_status.return_value = None
        return r
    return get


class DateExtractionOFGL(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        self.sortie = Path(dossier.name)
        self.meta = self.sortie / "epci_finances_meta.json"
        self.recuperer()
        # la première récupération est censée dater d'il y a longtemps
        infos = json.loads(self.meta.read_text(encoding="utf-8"))
        self.meta.write_text(json.dumps({**infos, "date_extraction": ANCIENNE}), encoding="utf-8")

    def recuperer(self, **valeurs):
        with mock.patch.object(fetch_ofgl, "OUT", self.sortie), \
             mock.patch.object(fetch_ofgl.requests, "get", reponses(**valeurs)), \
             contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(fetch_ofgl.main(), 0)

    def date(self):
        return json.loads(self.meta.read_text(encoding="utf-8"))["date_extraction"]

    def test_contenu_identique_garde_la_date(self):
        self.recuperer()
        self.assertEqual(self.date(), ANCIENNE)

    def test_valeur_de_finances_corrigee_change_la_date(self):
        self.recuperer(drf=1001.0)
        self.assertNotEqual(self.date(), ANCIENNE)

    def test_population_dgf_corrigee_change_la_date(self):
        self.recuperer(pop=50001)
        self.assertNotEqual(self.date(), ANCIENNE)

    def test_integration_corrigee_change_la_date(self):
        self.recuperer(cif=0.41)
        self.assertNotEqual(self.date(), ANCIENNE)


if __name__ == "__main__":
    unittest.main()
