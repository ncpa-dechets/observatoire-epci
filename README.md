# Observatoire EPCI — Normandie-Cabourg-Pays d'Auge

Le site s'ouvre sur une **Synthèse** et se parcourt en cinq rubriques ; sous les onglets, une barre de
réglages est commune aux pages concernées (périmètre de comparaison ou année) :

- **Synthèse** (`#synthese`) : douze indicateurs de pilotage rangés par question (démographie, pression
  touristique, construction, emploi, revenus, finances, déchets). Chaque carte donne la valeur, l'évolution,
  la place dans le périmètre, la date d'extraction, un lien vers le détail et un bouton « Copier le lien ».
- **Parmi les territoires** : NCPA comparée aux 1 255 EPCI de France sur 52 indicateurs et 10 thèmes —
  *Ce qui distingue NCPA* et *Carte des EPCI*. La page *Déchets* (organisation du service et production
  par flux) est retirée du menu mais reste joignable à l'adresse `#territoires/tdechets`.
- **De l'intérieur** : les 38 communes — vue d'ensemble, six thématiques (démographie, logement, construction,
  emploi, capacité d'accueil touristique, revenus), carte. Chaque bloc commence par une phrase de conclusion ;
  la méthode est repliée sous « Méthode et limites » (dépliée automatiquement à l'impression).
- **Outils & méthode** : *Se situer*, *EPCI jumeaux*, *Duel d'EPCI*, *Duel de communes*, *Données et
  couverture* (atlas des communes, export CSV, couverture, règles d'agrégation), *Méthode des comparaisons*.
- **Rapports** : portrait imprimable de l'intercommunalité, portrait imprimable des communes cochées.

Les deux pages *Rapport* composent un document A4 à partir de cases à cocher (thèmes, communes,
graphiques, numéros de page). L'aperçu est paginé feuille par feuille et correspond exactement à
l'impression ; « Imprimer ou enregistrer en PDF » produit un document sans en-tête ni pied ajoutés
par le navigateur (pas de date, d'adresse ni de titre d'onglet) : la page d'impression a une marge
nulle et chaque feuille porte ses propres marges.

Chaque page a une adresse propre, réglages compris (`#territoires/jumeaux?perim=ca`,
`#territoires/tduel/<SIREN>`, `#territoires/situer?ind=TX_RS`, `#communes/carte?annee=2015`…), que le bouton « Copier le lien »
place dans le presse-papiers. L'adresse garde l'espace d'origine de la page (`territoires` ou `communes`), même
quand le menu la range ailleurs : les liens déjà diffusés restent valables. Un lien sans réglage désigne le réglage par défaut. Une ressource partagée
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
    comparaison.csv             les 52 ratios (termes du numérateur et du dénominateur, période, thème)
    perimetres.json             périmètres : littorales et touristiques, CA 25–80 k hab., France
    melodi.json                 mesures INSEE Melodi et listes de types d'équipements BPE
  sources/              Entrées déposées à la main
    saisie_valeurs_NCPA.xlsx    classeur de saisie (Valeurs, Indicateurs, Communes, Sources)
    communes.geojson            contours communaux IGN
  processed/            Données traitées, VERSIONNÉES — format long, une ligne = une valeur
    valeurs_communes.csv        commune × année × indicateur × valeur
    indicateurs.csv, sources.csv, communes.csv (avec superficie)
    communes_simpl.geojson      contours simplifiés pour le web
    epci_ref.csv, epci_membres.csv   référentiel des 1 255 EPCI (Etalab)
    epci_insee.csv, epci_mesures.csv  base comparateur INSEE
    epci_melodi.csv             navettes, emploi, âges, chômage, BPE, hébergement (INSEE Melodi)
    epci_finances.csv           comptes consolidés des EPCI, €/hab (OFGL)
    epci_population_dgf.csv     population DGF des EPCI (OFGL, critères des dotations)
    epci_integration.csv        intégration intercommunale : CIF, potentiel fiscal, parts de l'EPCI (OFGL)
    epci_sinoe.csv              déchets : tonnages, kg/hab publiés, déchèteries, coût aidé (ADEME SINOE)
    epci_dechets_service.csv    organisation du service déchets de chaque EPCI (compétences, syndicats)
    epci_contours.geojson       contours simplifiés des EPCI (Etalab, 1 000 m), embarqués
    regions_contours.geojson    contours des régions (Etalab, 1 000 m), repère sur la carte des EPCI
    communes_littoral.csv       communes soumises à la loi Littoral (ANCT)
    pyramide_ages.csv           population par sexe et âge, NCPA et ses communes (INSEE Melodi)
    epci_comparaison.csv        EPCI × ratio × valeur, pour Se situer et Jumeaux
    epci_attributs.csv          nature, population, communes littorales, périmètres de chaque EPCI
  raw/                  Téléchargements bruts — ignoré par Git
scripts/
  build_data.py         classeur + contours → CSV longs
  fetch_epci.py         référentiel EPCI Etalab
  fetch_insee.py        base du comparateur de territoires INSEE
  fetch_littoral.py     communes de la loi Littoral (Observatoire des territoires)
  fetch_melodi.py       mesures complémentaires INSEE Melodi (API, ~2 min, 30 requêtes/min)
  fetch_pyramide.py     pyramide des âges de NCPA et de ses communes (INSEE Melodi)
  fetch_ofgl.py         finances consolidées, intégration et population DGF des EPCI (OFGL)
  fetch_sinoe.py        déchets ménagers et organisation du service (ADEME SINOE, API data-fair)
  extraction.py         écriture des fichiers OFGL et SINOE, et de leur date d'extraction
  fetch_contours_epci.py  contours des EPCI et des régions pour la carte
  build_epci.py         base EPCI + configuration → ratios comparables de tous les EPCI
  check_data.py         contrôles de cohérence, bloquants en cas d'erreur
  build_site.py         assemble dist/index.html
src/
  index.template.html   mise en page et styles
  js/                   modules du tableau de bord, chargés dans l'ordre des numéros
vendor/                 MapLibre GL JS 5.24.2, embarqué (pas de CDN) ; version à suivre à la main
tests/                  régressions du fichier construit (Node) et des dates d'extraction (Python)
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
python -m unittest discover -s tests  # dates d'extraction
```

Pour la base EPCI (les sorties sont versionnées : facultatif en local) :

```bash
python scripts/fetch_epci.py
python scripts/fetch_insee.py    # ou --local chemin/vers/comparateur.parquet
python scripts/fetch_littoral.py
python scripts/fetch_melodi.py
python scripts/fetch_pyramide.py
python scripts/fetch_ofgl.py
python scripts/fetch_sinoe.py
python scripts/fetch_contours_epci.py
python scripts/build_epci.py     # à relancer après toute modification de data/config/
```

Sans cette base, les cartes de revenus EPCI récents affichent « indisponible » ; elles ne
substituent pas une moyenne de médianes communales au chiffre publié par l'INSEE.

La date d'extraction affichée est celle du dernier changement de contenu de la source : elle
n'avance pas quand une mise à jour mensuelle retrouve des données identiques.

## Conventions de restitution

- **Phrases de conclusion.** Elles sont rédigées par le code à partir des valeurs affichées, jamais saisies :
  elles changent avec les données et le périmètre, et disparaissent si une valeur manque.
- **Synthèse.** Une évolution n'est affichée que si la même grandeur existe à deux millésimes comparables ;
  sinon la carte dit pourquoi elle manque.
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
  le comparateur INSEE, Melodi et l'OFGL, sans imputation (seuls les dénombrements d'équipements
  et d'hébergements valent 0 quand un EPCI n'en a aucun). NCPA est toujours ajoutée au périmètre
  affiché. Les jumeaux reposent sur des scores z (tailles en logarithme) et une distance où chaque
  thème pèse autant ; les finances ont un poids nul par défaut et sont exclues de la comparaison
  CA / CC, car les compétences exercées diffèrent d'un EPCI à l'autre.
- **Finances.** Comptes consolidés (budget principal et budgets annexes), en euros par habitant,
  dernier exercice publié ; l'investissement en moyenne sur trois exercices.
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
| Navettes, emploi, âges, BPE, hébergement touristique (Melodi) | INSEE | Licence Ouverte 2.0 |
| Comptes consolidés des groupements à fiscalité propre | OFGL | Licence Ouverte 2.0 |
| Contours des EPCI | Etalab, d'après IGN Admin Express | Licence Ouverte 2.0 |
| Fond de carte Positron | OpenFreeMap, données © contributeurs OpenStreetMap | ODbL |
| MapLibre GL JS | MapLibre | BSD-3-Clause (`vendor/LICENSE-maplibre.txt`) |

La feuille de route est dans [`ROADMAP.md`](ROADMAP.md).
