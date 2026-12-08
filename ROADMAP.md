# Feuille de route

Cinq phases, chacune utilisable seule. Les durées sont des ordres de grandeur.

---

## Avant tout : deux décisions

- [ ] **Validation de la publication.** Un site public au nom de NCPA engage l'institution.
  À présenter à la hiérarchie comme une ressource ouverte au service des communes et des
  services, construite uniquement sur des données publiques.
- [ ] **Dépôt public ou privé.** GitHub Pages est gratuit pour un dépôt public. Pour un dépôt
  privé, il faut un abonnement payant — et le site publié reste public dans tous les cas,
  sauf avec GitHub Enterprise. Conséquence : **aucune donnée interne non publiable dans ce
  dépôt** (tonnages détaillés, données nominatives, fichiers fonciers MAJIC).

---

## Phase 0 — Mettre le socle en ligne · ≈ 1 heure

- [x] Créer le dépôt sur GitHub (`ncpa-dechets/observatoire-epci`)
- [x] Déposer le contenu de ce dossier et pousser sur `main`
- [x] *Settings → Pages → Source* : choisir **GitHub Actions**
- [x] *Settings → Actions → General → Workflow permissions* : **Read and write**
- [x] Vérifier que *Publication du site* passe au vert et ouvrir l'adresse affichée
- [x] Lancer à la main *Actions → Mise à jour des données → Run workflow* (premier passage le 2026-11-11)

## Phase 1 — Éprouver la base EPCI · ≈ une demi-journée

- [x] Lire l'inventaire du premier passage : structure conforme, 1 251 EPCI, 28 mesures
- [x] Vérifier la taille de `epci_insee.csv` : 5,9 Mo
- [x] Retirer `continue-on-error` dans `maj-donnees.yml`
- [x] Choisir les mesures de comparaison : 16 ratios sur quatre thèmes, consignés dans
      `data/config/comparaison.csv` (le comparateur n'en permet pas davantage — voir phase 2 bis)
- [x] Liste des communes de la loi Littoral : `fetch_littoral.py`. La liste data.gouv de 2016
      ne répond plus ; la source retenue est l'Observatoire des territoires (ANCT), COG 2026

## Phase 2 — Modules « Se situer » et « Jumeaux » · fait en novembre 2026

- [x] Onglet *Se situer* : rang, percentile et répartition sur trois périmètres (littorales et
      touristiques, CA de 25 à 80 k hab., France), export CSV long
- [x] Encadré *NCPA face aux agglomérations* : médianes des CA et des CC de même taille
- [x] Normalisation des mesures (score z sur le périmètre de comparaison)
- [x] Distance pondérée à NCPA, poids égaux par thème par défaut, curseurs de repondération
- [x] Pour chaque jumeau : les indicateurs qui rapprochent et ceux qui éloignent
- [x] Carte des EPCI colorés par indicateur ou par ressemblance : contours Etalab à 1 000 m,
      1,1 Mo, embarqués (le fichier passe à 2,9 Mo et reste consultable hors connexion)
- [x] Site réorganisé en deux espaces (« Parmi les territoires » / « De l'intérieur »),
      adresses partageables, synthèse comparative imprimable, duel avec n'importe quel EPCI

## Phase 2 bis — Enrichir la comparaison · fait en novembre 2026

Le comparateur INSEE ne contient ni tourisme, ni âges, ni chômage, ni équipements. Ce sont
pourtant les arguments les plus forts pour montrer que NCPA « fonctionne comme une agglomération ».
Les obtenir pour tous les EPCI en agrégeant des fichiers communaux nationaux via `epci_membres.csv` :

Plutôt que d'agréger des fichiers communaux, l'API Melodi de l'INSEE fournit directement le niveau EPCI.

- [x] Capacité d'accueil touristique : lits marchands, taux de fonction touristique, part de l'hôtellerie
- [x] Part des 65 ans et plus, taux de chômage
- [x] Pyramide des âges de NCPA et de chacune des 38 communes, contour France ou EPCI (Melodi, tableau POP1,
      âge révolu × sexe, regroupé en tranches de 5 ans) — `fetch_pyramide.py`, page *Démographie*
- [x] Équipements structurants (sélection versionnée dans `melodi.json`), généralistes, spécialistes
- [x] Concentration d'emploi, part des actifs travaillant dans leur commune
- [x] Finances consolidées OFGL : fonctionnement, personnel, impôts, investissement, épargne, dette
- [x] Page « Synthèse comparative » imprimable pour la DGS
- [x] Intégration intercommunale (OFGL) : CIF, part de l'EPCI dans les dépenses de fonctionnement et les frais
      de personnel de l'ensemble intercommunal, frais de personnel EPCI + communes par habitant ; en finances,
      potentiel fiscal et DGF par habitant DGF, effort fiscal agrégé. Les effectifs par EPCI n'existent pas en
      données ouvertes (la DGAFP ne publie que des totaux nationaux)
- [ ] Population présente estimée (pas de source ouverte au niveau EPCI ; proxys internes hors dépôt)
- [ ] Navettes entre EPCI (emplois occupés par des non-résidents) : fichier détaillé MOBPRO, lourd
- [x] Déchets : tonnages collectés par habitant (ADEME, SINOE), par collectivité de collecte — `fetch_sinoe.py`,
      thèmes « Déchets » et « Service déchets », page *Déchets*, double dénominateur INSEE / DGF.
      Seuls les EPCI qui exercent la collecte sont décrits (≈ 800 sur 1 255) ; les autres affichent leur syndicat
- [ ] Déchets, suite : mode de financement (TEOM / REOM) pour tous les EPCI à partir de la REI (OFGL), NCPA
      n'ayant pas répondu à cette question de l'enquête ; alerte sur le biais TEOM / REOM du ratio « Impôts et
      taxes » ; évolution 2019–2023 ; passer au millésime de collecte 2025 et aux coûts 2023 quand ils seront publiés
- [ ] Monter `fetch_epci.py` et `fetch_contours_epci.py` au millésime 2026 en janvier

## Phase 3 — Sortir progressivement du classeur manuel · au fil de l'eau

Le classeur reste l'interface de saisie tant que c'est utile ; chaque source automatisée
en sort une partie.

- [ ] Explorer l'API Melodi de l'INSEE : les jeux de données du comparateur en sont issus,
      et une requête ciblée remplacerait le téléchargement du fichier complet
- [ ] Automatiser source par source, de la plus fréquente à la plus rare : Sitadel (mensuel),
      offre touristique (annuel), recensement (annuel), Filosofi
- [ ] À terme, faire des CSV longs la source de vérité et du classeur une simple vue

## Phase 4 — Robustesse et méthode · continu

- [ ] **Double dénominateur** : afficher les ratios par habitant permanent ET par population
      présente estimée. Les proxys internes (tonnages, taxe de séjour) restent hors du dépôt
      public ; seuls les ratios agrégés publiables y entrent
- [ ] Étiqueter chaque millésime publié (`git tag v2026.09`) et tenir un journal des changements
- [ ] Test automatique du rendu (ouverture de chaque onglet dans un navigateur sans écran,
      échec si erreur JavaScript)
- [ ] Domaine personnalisé si l'observatoire est validé

---

## Pièges connus

- **Un commit fait par GitHub Actions ne déclenche pas d'autre workflow.** D'où le
  déclencheur `workflow_run` dans `publication.yml` : ne pas le retirer.
- **Les workflows planifiés sont désactivés après 60 jours sans activité** sur un dépôt
  public. Si aucune donnée ne change pendant deux mois, réactiver depuis l'onglet Actions.
- **Les URL de l'INSEE peuvent changer d'une édition à l'autre.** Elles sont regroupées en
  tête de chaque script.
- **La version du référentiel Etalab est figée** (`fetch_epci.py`). La monter chaque année
  après la publication du nouveau Code officiel géographique, en janvier.
- **Le classeur Excel est binaire** : ses modifications sont illisibles dans Git. Les CSV de
  `data/processed/` servent de trace lisible de ce qui a changé.

## Calendrier indicatif des sources

À confirmer pour chaque édition : les dates de l'INSEE varient d'une année sur l'autre.

| Source | Rythme | Période habituelle |
|---|---|---|
| Code officiel géographique | annuel | janvier |
| Offre d'hébergement touristique | annuel | début d'année |
| Recensement de la population | annuel | fin juin |
| Base du comparateur de territoires | annuel | septembre |
| Filosofi | annuel | variable |
| Sitadel | mensuel | fin de mois |
| Enquête Collecte ADEME (SINOE) | biennal, années impaires | publiée en continu, complète environ 18 mois après l'année |
| Population DGF (DGCL) | annuel | printemps |
