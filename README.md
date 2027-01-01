# inventory_nx

**Français** | [English](README.en.md)

Application web de saisie rapide d'inventaire, en français et en anglais.
Elle fonctionne directement dans le navigateur, sans rien installer.

Version 2.6 : [voir les nouveautés](NOUVEAUTES.md) · [installer, transférer, revenir en arrière](INSTALLATION.md).

## Fonctions

- Ajouter, modifier, supprimer et rechercher des articles
- Classer chaque article en **Stock** ou **Défectueux**
- Additionner les quantités quand le même article est ajouté deux fois avec le même type
- Sauvegarder la liste dans le navigateur
- Exporter en Excel : un fichier par année, avec un onglet par inventaire de cette année, nommé par sa date, en anglais ou en français (choix par inventaire, bloqué dès qu'il contient un article)
- Voir dans chaque onglet deux tableaux côte à côte : articles du catalogue, et articles hors catalogue avec qui les a ajoutés et quand
- Choisir le dossier des fichiers Excel (Chrome ou Edge) : ils y sont enregistrés à chaque nouvel inventaire et avec **Sauvegarder**
- Partager entre plusieurs PC avec un serveur, en option ([notice du serveur](server/README.md))
- Choisir qui peut saisir : tous les utilisateurs, ou seulement les chefs d'équipe
- Donner à un chef d'équipe des droits d'administration : simples utilisateurs, inventaires, catalogue
- Créer des utilisateurs (`prenom.n`), qui se connectent sans mot de passe (⚙ → Utilisateurs)
- Réserver les paramètres à l'administrateur : il choisit son mot de passe à la première ouverture de ⚙
- Exporter la liste affichée en JSON (sauvegarde) ou en CSV, par le menu **Exporter et importer**
- Limiter ce menu selon le rôle : tout pour l'administrateur ; Excel, dossier Excel et CSV pour un chef d'équipe ; rien pour un utilisateur
- Importer une sauvegarde JSON
- Scanner des codes-barres avec un lecteur USB ou Bluetooth : l'article est choisi et le curseur va sur la quantité. Pour l'ajouter sans rien toucher : ⚙ → Scan code-barres → Ajout automatique après scan
- Tenir la liste des articles connus (⚙ → Catalogue articles) : liste à choisir dans le champ Article, numéros inconnus signalés ou refusés, codes-barres reliés aux articles
- Après l'export Excel, remettre la liste à zéro : la suite s'ajoute dans le même onglet, et les quantités d'un même numéro sont additionnées
- Avec le serveur : remplir le catalogue depuis un fichier du serveur ou depuis Priority, en lecture seule (⚙ → Catalogue articles)
- Avec le serveur : mot de passe par utilisateur, une session par compte, déconnexion automatique, liste des personnes connectées et sauvegarde quotidienne
- Faire une sauvegarde complète d'un PC, la vérifier, la restaurer et l'importer sur le serveur (⚙ → Sauvegarde et transfert)
- Garder une copie de secours automatique des listes dans le dossier Excel (sans serveur), et la reprendre
- Réunir les listes de plusieurs PC dans un seul Excel par un dossier partagé, sans serveur (⚙ → Inventaires → Partagé avec d'autres PC)
- Scanner avec la caméra du téléphone (⚙ → Scan code-barres), à une adresse HTTPS
- Exporter la configuration d'un PC et l'importer sur les autres (⚙ → Copier la configuration) ; elle est aussi copiée dans le dossier Excel, pour la reprendre si le navigateur est vidé
- Gérer plusieurs inventaires (⚙ → Inventaires) et passer de l'un à l'autre dans la page de saisie
- Fermer ou archiver chaque inventaire : la liste reste visible et exportable, mais n'est plus modifiable
- Changer la langue (français / anglais), le thème (clair / sombre) et les couleurs

## Utilisation

1. Télécharger le projet : **Code → Download ZIP**, puis extraire le dossier.
2. Ouvrir `index.html` dans un navigateur.
3. Saisir l'article, la quantité et le type, puis appuyer sur **Entrée**.

Les réglages s'ouvrent avec le bouton ⚙.

## Où sont les données ?

Sans serveur, les articles et les réglages restent dans le navigateur de l'appareil utilisé.
Ils ne sont jamais envoyés sur GitHub. Avec le serveur, ils sont enregistrés dessus et partagés. Sans serveur :

- Un autre navigateur ou un autre PC n'affiche pas la même liste.
- Effacer les données du navigateur efface aussi l'inventaire.
- Déplacer le dossier de l'application peut faire disparaître la liste affichée.
- Pour garder une copie ou changer de PC : **Exporter (JSON)**, puis **Importer (JSON)** sur l'autre appareil. L'import remplace la liste affichée.
- Les utilisateurs et le mot de passe administrateur existent aussi dans ce navigateur seulement. Ils évitent les erreurs, mais ne protègent pas contre une personne qui a accès au PC.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Page de saisie |
| `appV1_2_corrige.js` | Fonctionnement de la saisie |
| `style_statut_titre.css` | Apparence de la page de saisie |
| `settings_multilingue.html` | Page des paramètres |
| `settings_multilingue.js` | Fonctionnement des paramètres |
| `settings.css` | Apparence des paramètres |
| `excel.js` | Création du fichier Excel |
| `excel_files.js` | Contenu et dossier des fichiers Excel |
| `backup.js` | Copie de secours automatique dans ce dossier |
| `users.js`, `settings_users.js`, `users.css` | Utilisateurs, administrateur et connexion |
| `i18n.js` | Traductions français / anglais |
| `article_picker.js` | Liste du catalogue sous le champ Article |
| `catalog_csv.js`, `settings_source.js` | Lecture d'un catalogue CSV, source du catalogue |
| `README.md`, `INSTALLATION.md`, `NOUVEAUTES.md` | Présentation, installation et nouveautés (en anglais : `.en.md`) |
| `config.js`, `store.js`, `sync.js` | Enregistrement sur ce PC ou sur le serveur |
| `server/` | Serveur optionnel et sa notice |
| `tests/` | Vérifications automatiques (nécessitent Playwright) |
| `CLAUDE.md` | Guide technique pour Claude Code (en anglais) |

## Pas encore disponible

Ces options sont affichées avec la mention « Bientôt » et ne sont pas encore utilisables :

- Envoi vers SharePoint et Power Automate
- Export PDF
- Espagnol, allemand et hébreu

## Dernières corrections

- Les listes Statut, Langue et Thème ne sont plus vides à la première ouverture des paramètres.
- Le bouton « ＋ Ajouter » suit le changement de langue.
- Le message « Application prête » est traduit en anglais.
- Un échec de sauvegarde n'est plus caché par un message de succès.
