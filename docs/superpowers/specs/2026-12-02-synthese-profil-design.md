# Synthèse : profil d'ensemble de NCPA

*Petite évolution, 2 décembre 2026*

## Intention
La page Synthèse est lue par la DGS. Aujourd'hui, elle tient en neuf messages écrits, un par thème. La DGS doit voir en dix secondes où NCPA se distingue du périmètre choisi, sans lire chaque ligne.

## Objectifs
- Une image unique en tête de la carte « Ce qu'il faut retenir ». Elle place NCPA sur chacun des thèmes.
- Les messages en texte restent dessous, inchangés, pour le détail.

## Hors champ
- Pas de jugement « bien / mal » : aucun code couleur vert/rouge.
- Pas d'histogramme par message. C'était l'approche B, non retenue.
- Pas de changement des tuiles, des jumeaux ni du tableau agglomération.

## Approches envisagées
- **A. Profil d'ensemble (retenue).** Une ligne par thème, axe en percentile de 0 à 100, médiane au centre, NCPA en point. Lecture immédiate de ce qui sort du lot. La limite : l'image montre une position, pas un écart en valeur. Les messages le donnent.
- **B. Mini-histogramme par message**, en reprenant `bande()` de « Se situer ». Coût faible, mais la page reste une liste de neuf lignes.
- **Radar, écarté.** L'ordre des branches est arbitraire et les écarts sont mal lisibles.

## Conception
- **Source des données :** `messagesSynthese(perim)`. On prend le même indicateur par thème que le message, pour que l'image et le texte racontent la même chose. La position est `rg.pct`.
- **Rendu :** un SVG en ligne, sans bibliothèque, dans le style des `bande()` existantes.
  - Une ligne par thème : libellé du thème à gauche, piste horizontale de 0 à 100.
  - La médiane est un trait vertical en tirets au centre. Des repères discrets à 10 et 90 marquent les zones « parmi les plus bas » et « parmi les plus élevés ».
  - NCPA est un point rouge, la couleur de NCPA déjà utilisée sur le site (`C.rouge`). Le point est plus grand et plus opaque à mesure qu'il s'éloigne de 50. À droite figure la valeur formatée (`epFmt`).
  - Sous l'axe : « plus bas ← médiane du périmètre → plus élevé ».
- **Suit le périmètre :** l'image se redessine avec `pageSyntheseComparee()`, donc à chaque changement du sélecteur « Comparer avec ».
- **Impression :** doit rester lisible avec le bouton « Imprimer ». SVG vectoriel, pas de dépendance au survol.

## Laissé au développeur
- Les dimensions exactes, l'espacement et les règles de taille ou d'opacité du point.
- Une info-bulle au survol (libellé complet de l'indicateur, rang). Facultative.
- Un clic sur une ligne pour aller à « Se situer ». Facultatif.
