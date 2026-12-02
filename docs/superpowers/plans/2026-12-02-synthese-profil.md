# Synthèse : profil d'ensemble — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Afficher, en tête de « Ce qu'il faut retenir », un profil SVG plaçant NCPA par thème (percentile 0–100 dans le périmètre).

**Architecture:** Une fonction pure `profilSynthese(msgs)` dans `src/js/07b-synthese-comparee.js` produit le SVG à partir de `messagesSynthese(perim)` ; `pageSyntheseComparee()` l'injecte dans un nouveau conteneur `#ts-profil`. Styles dans le bloc « synthèse comparative » du gabarit.

**Tech Stack:** JS sans dépendance, SVG en ligne, tests `node --test` sur `dist/index.html` construit par `scripts/build_site.py`.

**Spec:** `docs/superpowers/specs/2026-12-02-synthese-profil-design.md`

## Global Constraints
- Aucun code couleur « bien / mal » : NCPA en `C.rouge` uniquement.
- Même indicateur par thème que le message correspondant.
- Lisible à l'impression : SVG vectoriel, aucune information réservée au survol.

## Review Focus
- Percentile extrême (0 ou 100) : le point reste dans la piste, la valeur à droite n'est pas rognée.
- Périmètre restreint où un thème n'a pas de message (n < 10) : le profil a autant de lignes que de messages, sans trou.
- NCPA pile à la médiane (pct = 50) : point visible, rayon minimal, pas de NaN.
- Largeur de fenêtre étroite : le SVG se réduit sans déborder de la carte (`max-width:100%`).
- Changement de périmètre : le profil est redessiné (appel dans `pageSyntheseComparee`).

---

### Task 1: Profil SVG dans la Synthèse

**Files:**
- Modify: `src/js/07b-synthese-comparee.js`
- Modify: `src/index.template.html` (conteneur `#ts-profil` avant `#ts-messages`, CSS `.profil`)
- Test: `tests/dashboard.test.cjs`

**Interfaces:**
- Consumes: `messagesSynthese(perim) -> [{theme, r, rg:{v,pct,rang,bas,n}, st}]`, `epFmt(id, v)`, `rangTexte(rg)`, `C`.
- Produces: `profilSynthese(msgs) -> string` (SVG) ; constante `PROFIL = {w, ligne, x0, x1}` (géométrie, `x(pct) = x0 + pct/100*(x1-x0)`).

- [ ] **Step 1: Test** `profil de synthèse : une ligne par message, point placé au percentile` — `ouvre('tsynthese')` ; `#ts-profil` contient un `<svg`, autant de `class="profil-pt"` que de messages, chaque `cx` égal à `x(pct)` à 0,1 près, aucun `NaN|undefined`.
- [ ] **Step 2:** `python scripts/build_site.py && node --test tests/dashboard.test.cjs` → le nouveau test échoue.
- [ ] **Step 3:** Implémenter `profilSynthese`, le conteneur et le CSS. Rayon `4 + 4·|pct−50|/50`, opacité `0,45 + 0,55·|pct−50|/50`, tige fine de 50 au point, zones 0–10 et 90–100 teintées `C.sable`, médiane en tirets `C.ardoise`, `<title>` par ligne (libellé, valeur, rang).
- [ ] **Step 4:** Rebuild + tests → tout passe.
- [ ] **Step 5:** Vérification dans le navigateur (serveur `site`), périmètres « France » et « Littorales et touristiques ».
