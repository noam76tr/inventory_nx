# CLAUDE.md

Guide pour Claude Code dans ce dépôt. L'utilisateur parle français : lui répondre en français.

## Le projet

Application web de saisie d'inventaire (article, quantité, Stock/Défectueux), en français et en anglais.
HTML, CSS et JavaScript simples : pas de dépendance, de compilation, ni de tests automatiques.
Les données restent dans le navigateur (`localStorage`). L'envoi vers SharePoint n'est **pas encore développé**.

## Lancer l'application

Ouvrir `index_multilingue.html`, ou servir le dossier :

```
python -m http.server 8000
```

puis aller sur http://localhost:8000/index_multilingue.html. Le `localStorage` dépend de l'adresse :
les données saisies via `file://` n'apparaissent pas via `http://localhost`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index_multilingue.html` | Page de saisie ; contient l'objet `CONFIG` (identifiant par défaut) |
| `appV1_2_corrige.js` | Logique de la saisie : ajout, modification, suppression, sauvegarde, import/export |
| `style_statut_titre.css` | Styles de la page de saisie |
| `settings_multilingue.html` / `.js` | Page des paramètres : lecture, validation, enregistrement |
| `settings.css` | Styles des paramètres (minifié sur une ligne) |
| `i18n.js` | Traductions et changement de langue, partagé par les deux pages |

`i18n.js` doit être chargé avant le script de la page. Il expose `window.InventoryI18n`
(`t`, `setLanguage`, `getLanguage`) et émet l'événement `inventory:language`.

## Clés `localStorage`

| Clé | Contenu |
|---|---|
| `inventory_settings_v1` | Tous les paramètres (JSON) |
| `inventory_data:<identifiant>` | Lignes de l'inventaire |
| `inventory_data` | Ancienne clé, lue une fois pour migration |
| `inventory_language` | `fr` ou `en` ; prioritaire sur `defaultLanguage` |
| `inventory_theme` | `light` ou `dark` ; prioritaire sur `theme` |

Ne pas renommer ces clés sans migration : les utilisateurs perdraient l'accès à leurs données.
Changer l'identifiant d'inventaire ouvre une autre liste ; l'ancienne reste stockée.

## Import et export

- JSON (`exportJSON` / `importJSON`) : sauvegarde complète, `{ inventaireId, articles }`. L'import **remplace** la liste après confirmation.
- CSV (`exportCSV`) : pour Excel, sans réimport. Séparateur selon la région du navigateur ; `csvArticle` protège les numéros qu'Excel modifierait.
- `cleanRows` valide les lignes lues, depuis un fichier comme depuis le `localStorage`.

## Ajouter une traduction

La clé est le **texte français exact**, ponctuation comprise. Ajouter l'anglais dans `translations.en`
(l'entrée `fr` est facultative : une clé absente s'affiche telle quelle). Dans le JavaScript, passer par `tr('…')`.
Un texte construit en JavaScript doit être recalculé dans l'écouteur `inventory:language`.

## Ajouter un paramètre

1. Ajouter un champ avec un `name` dans `settings_multilingue.html` : il est chargé et enregistré automatiquement.
2. Ajouter sa valeur par défaut dans `defaults` de `appV1_2_corrige.js`, identique à celle du HTML.
3. L'utiliser via `settings.<nom>`.
4. Traduire ses libellés dans `i18n.js`.

## Règles

- Afficher les saisies avec `textContent`, jamais `innerHTML`.
- Écrire les lignes avec `persist()` ou `writeJSON()`, et n'annoncer un succès que si le résultat est `true`.
- `type` vaut toujours `Stock` ou `Défectueux` dans les données ; seul l'affichage est traduit.
- Garder les `id` HTML utilisés par le JavaScript.
- Ne jamais mettre de mot de passe, jeton ou URL de flux secrète dans le code ou les paramètres.
- Fichiers en UTF-8.
- `README.md` (français) et `README.en.md` (anglais) doivent rester identiques sur le fond : modifier les deux.

## Affiché mais sans effet pour l'instant

- Envoi SharePoint, test de connexion, création / clôture / archivage d'inventaire
- `inventoryStatus` : affiché seulement, ne bloque pas la saisie
- `inventoryName`, `inventoryDescription`, `multipleInventories`
- `freeEntry`, `catalogRequired`, `catalogValidation`, `catalogList`
- `scannerUsb`, `scannerBluetooth`, `autoAddScan`
- `exportExcel`, `exportPdf` (`exportCsv` affiche ou masque le bouton CSV)
- Langues espagnol, allemand et hébreu : reviennent au français

## Vérifier une modification

Tester dans un navigateur : ajout, modification, suppression, réinitialisation, rechargement de la page,
passage FR ↔ EN sur les deux pages, et ouverture des paramètres avec un `localStorage` vide.
