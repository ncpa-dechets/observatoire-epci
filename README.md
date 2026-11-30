# Observatoire territorial — Normandie-Cabourg-Pays d'Auge

Tableau de bord des données publiques sur les 38 communes de NCPA : démographie, logement,
construction, emploi, capacité d'accueil touristique, revenus — et comparaison de NCPA avec
les autres intercommunalités françaises (onglets *Se situer* et *EPCI jumeaux*). Une ressource partagée
pour éclairer les décisions, construite à partir de sources ouvertes et documentée pour
que chaque chiffre puisse être retracé jusqu'à son origine.

Le site est un **fichier HTML unique et autonome** : publié sur GitHub Pages, il peut aussi
être téléchargé et ouvert hors connexion (seuls les fonds de carte demandent internet).
Le seul livrable est **`dist/index.html`**, généré à la construction. Le fichier `index.html`
à la racine est un point d'entrée local sans données, qui renvoie vers ce livrable.

---

## Organisation du dépôt

```
data/
  config/               Paramètres versionnés de la comparaison inter-EPCI
    comparaison.csv             les 16 ratios (numérateur, dénominateur, période, thème)
    perimetres.json             périmètres : littorales et touristiques, CA 25–80 k hab., France
  sources/              Entrées déposées à la main
    saisie_valeurs_NCPA.xlsx    classeur de saisie (Valeurs, Indicateurs, Communes, Sources)
    communes.geojson            contours communaux IGN
  processed/            Données traitées, VERSIONNÉES — format long, une ligne = une valeur
    valeurs_communes.csv        commune × année × indicateur × valeur
    indicateurs.csv, sources.csv, communes.csv (avec superficie)
    communes_simpl.geojson      contours simplifiés pour le web
    epci_ref.csv, epci_membres.csv   référentiel des 1 255 EPCI (Etalab)
    epci_insee.csv, epci_mesures.csv  base comparateur INSEE
    communes_littoral.csv       communes soumises à la loi Littoral (ANCT)
    epci_comparaison.csv        EPCI × ratio × valeur, pour Se situer et Jumeaux
    epci_attributs.csv          nature, population, communes littorales, périmètres de chaque EPCI
  raw/                  Téléchargements bruts — ignoré par Git
scripts/
  build_data.py         classeur + contours → CSV longs
  fetch_epci.py         référentiel EPCI Etalab
  fetch_insee.py        base du comparateur de territoires INSEE
  fetch_littoral.py     communes de la loi Littoral (Observatoire des territoires)
  build_epci.py         base EPCI + configuration → ratios comparables de tous les EPCI
  check_data.py         contrôles de cohérence, bloquants en cas d'erreur
  build_site.py         assemble dist/index.html
src/
  index.template.html   mise en page et styles
  js/                   modules du tableau de bord, chargés dans l'ordre des numéros
vendor/                 MapLibre GL JS 5.6.0, embarqué (pas de CDN)
.github/workflows/
  maj-donnees.yml       mensuel : récupère, contrôle, enregistre si changement
  publication.yml       à chaque changement : construit et publie sur Pages
```

## Principes

- **Format long, sans exception.** Une ligne = un territoire × une période × un indicateur ×
  une valeur. Les formats pivotés ne sont produits qu'au moment de l'affichage.
- **Les données traitées sont versionnées.** L'historique Git de `data/processed/` est
  l'historique des millésimes : on peut toujours retrouver ce qui était publié à une date donnée.
- **Rien n'est publié sans contrôle.** `check_data.py` vérifie les identités comptables
  (parc = RP + RS + vacants, totaux d'hébergement), les conventions d'échelle des
  pourcentages, le rattachement des contours. Une erreur bloque la publication.
- **Aucune dépendance externe au chargement.** Données, contours et bibliothèque
  cartographique sont embarqués dans le fichier.

## Travailler en local

```bash
pip install -r scripts/requirements.txt
python scripts/build_data.py     # classeur → CSV
python scripts/check_data.py     # contrôles
python scripts/build_site.py     # → dist/index.html, à ouvrir dans le navigateur
node --test tests/dashboard.test.cjs  # Node.js 22+ : régressions sur le fichier construit
```

Pour la base EPCI (les sorties sont versionnées : facultatif en local) :

```bash
python scripts/fetch_epci.py
python scripts/fetch_insee.py    # ou --local chemin/vers/comparateur.parquet
python scripts/fetch_littoral.py
python scripts/build_epci.py     # à relancer après toute modification de data/config/
```

Sans cette base, les cartes de revenus EPCI récents affichent « indisponible » ; elles ne
substituent pas une moyenne de médianes communales au chiffre publié par l'INSEE.

## Conventions de restitution

- **Absence ≠ zéro.** Une somme intercommunale exige les 38 valeurs. Les calculs de capacité
  exigent toutes leurs composantes. Les approximations sur une couverture partielle sont signalées.
- **Report limité aux stocks du recensement.** Le dernier millésime de la série peut être
  utilisé entre deux observations, avec son année réelle. Une lacune communale à un millésime
  connu n'est pas comblée. Construction, hébergement annuel et revenus ne sont pas reportés.
- **Comparaison communale.** Le profil et les écarts de l'atlas prennent pour repère la
  médiane des communes renseignées ; la ligne « Ensemble EPCI » reste un agrégat territorial.
- **Construction.** Commencés / autorisés est un rapport de flux annuels, pas un taux de
  réalisation d'une cohorte de permis. Les surfaces commencées sont pondérées par les commencés.
- **Revenus.** La médiane et la pauvreté EPCI proviennent directement de la base INSEE,
  au millésime exact. Filosofi 2 (2023+) est séparé de l'historique 2012–2021, sans raccord de série.
- **Tourisme.** Les lits sont une capacité théorique, pas une mesure de fréquentation ou
  du dimensionnement des infrastructures.
- **Comparaison inter-EPCI.** Tous les EPCI sont décrits par les mêmes ratios, calculés depuis
  le comparateur INSEE, sans imputation. NCPA est toujours ajoutée au périmètre affiché. Les
  jumeaux reposent sur des scores z (tailles en logarithme) et une distance où chaque thème pèse
  autant. Capacité touristique, âges, chômage et équipements n'y figurent pas encore.
- **Exports.** Le CSV de l'atlas est en format long (territoire × indicateur) et conserve
  l'année sélectionnée, les millésimes sources, le statut, les reports et les liens sources.

La publication exécute les contrôles de données et les tests JavaScript avant déploiement.
Les tests de restitution utilisent un DOM simulé : ils ne remplacent pas une vérification
visuelle dans un navigateur.

## Mettre à jour les données

- **Données communales** : remplacer `data/sources/saisie_valeurs_NCPA.xlsx` et enregistrer
  (`git commit` + `git push`). La publication se relance seule.
- **Données nationales** : automatique le 3 de chaque mois. Pour forcer :
  onglet *Actions* → *Mise à jour des données* → *Run workflow*.

## Sources et licences

| Donnée | Producteur | Licence |
|---|---|---|
| Recensement, Filosofi, comparateur de territoires, tourisme | INSEE | Licence Ouverte 2.0 |
| Sitadel2 (permis de construire) | SDES | Licence Ouverte 2.0 |
| Contours communaux, orthophotographie | IGN | Licence Ouverte 2.0 |
| Référentiel des EPCI | Etalab (d'après le COG INSEE) | Licence Ouverte 2.0 |
| Communes de la loi Littoral | Observatoire des territoires (ANCT), d'après DGALN – SIDAUH | Licence Ouverte 2.0 |
| Fond de carte Positron | OpenFreeMap, données © contributeurs OpenStreetMap | ODbL |
| MapLibre GL JS | MapLibre | BSD-3-Clause (`vendor/LICENSE-maplibre.txt`) |

La feuille de route est dans [`ROADMAP.md`](ROADMAP.md).
