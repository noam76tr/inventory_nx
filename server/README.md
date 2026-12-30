# Serveur d'inventaire

**Français** · [English](README.en.md)

Partage les inventaires, les utilisateurs et les paramètres entre plusieurs PC. Aucune dépendance : seulement Node.js 18 ou plus.

## Où l'installer

Sur **un seul PC ou serveur toujours allumé**, sur le réseau de l'entreprise, avec [Node.js](https://nodejs.org) LTS. Les autres PC ouvrent seulement une adresse dans Chrome ou Edge : rien à y installer. Pour un essai, votre propre PC suffit.

## Démarrer

Sous Windows : double-cliquer sur `server/demarrer_serveur.bat`, choisir 1 (ce PC) ou 2 (réseau), puis choisir le mot de passe administrateur au premier démarrage. La fenêtre doit rester ouverte. Pour un vrai usage, le service informatique peut lancer la même commande comme un service Windows et ouvrir le port 3000 dans le pare-feu.

Ou à la main :

Premier démarrage, depuis le dossier du projet (le mot de passe administrateur est ensuite enregistré sous forme de hachage) :

```powershell
$env:ADMIN_PASSWORD="un-mot-de-passe"; $env:HOST="0.0.0.0"; node server/server.js
```

```bash
ADMIN_PASSWORD='un-mot-de-passe' HOST=0.0.0.0 node server/server.js
```

Ouvrir ensuite `http://nom-du-serveur:3000/settings_multilingue.html` pour créer les utilisateurs.

| Variable | Défaut | Rôle |
|---|---|---|
| `ADMIN_PASSWORD` | – | Obligatoire au premier démarrage seulement (8 caractères minimum) |
| `HOST` | `127.0.0.1` | `0.0.0.0` pour accepter les autres PC |
| `PORT` | `3000` | Port |
| `DATA_DIR` | `server/data` | Dossier des données |
| `BACKUP_DIR` | `server/data/sauvegardes` | Dossier des copies quotidiennes (de préférence sur un autre disque) |
| `CATALOG_DIR` | `server/data/catalogue` | Dossier du catalogue CSV, si la source est « Fichier sur le serveur » |
| `SECURE_COOKIE` | `false` | `true` si le site est en HTTPS |

## À savoir avant une mise en service

- **Mots de passe** : enregistrés hachés (scrypt), jamais en clair. L'administrateur donne un code provisoire, remplacé par la personne à sa première connexion. Il peut le réinitialiser, jamais le voir.
- **HTTP simple** : les mots de passe passent alors en clair sur le réseau. Avant un vrai usage, placer un reverse proxy HTTPS devant, puis mettre `SECURE_COOKIE=true`. Derrière un proxy, la limite d'essais (10 échecs en 5 minutes par adresse) compte pour tous les utilisateurs ensemble.
- **Sauvegarde automatique** : une copie par jour dans `sauvegardes`, les 30 dernières sont gardées. Elles sont sur le même disque, sauf si `BACKUP_DIR` indique un autre endroit.
- **Reprendre une copie** : arrêter le serveur, renommer `inventory.json`, copier le fichier voulu à sa place sous le nom `inventory.json`, redémarrer.
- **Protéger le dossier des données** : il contient les mots de passe hachés et les inventaires.
- **Une seule instance** à la fois par dossier de données. Prévu pour une petite équipe.
- **Sessions** : une par compte, 12 heures au plus, fermées après inactivité (30 minutes par défaut). Elles sont perdues au redémarrage : chacun se reconnecte.
- **Mot de passe administrateur oublié** : arrêter le serveur, puis double-cliquer sur `server/nouveau_mot_de_passe_admin.bat` (ou `node server/reset-admin.js`). Les données ne changent pas.

## Catalogue depuis un fichier du serveur ou depuis Priority

Réglages : ⚙ → Catalogue articles, comme administrateur.

- **Fichier** : un CSV `Article ; Désignation ; Code-barres` dans `CATALOG_DIR`. Seul le nom du fichier se choisit dans l'application.
- **Priority** : lecture seule (requêtes GET de l'API REST OData). HTTPS obligatoire, sauf sur la machine elle-même.
- **À préparer par l'informatique** : adresse du service (jusqu'à `tabula.ini`), société, jeton d'accès (PAT) d'un compte limité à la lecture, écran ouvert à l'API (`LOGPART` au départ), noms des champs, et accès réseau du serveur vers Priority.
- **Identifiants** : dans `identifiants.json`, dans le dossier des données. Ils ne sont ni hachés ni chiffrés, car le serveur doit les envoyer à Priority : limitez l'accès à ce dossier. Ils ne sont ni dans les sauvegardes, ni dans les journaux, ni dans la page. Ils sont oubliés si l'adresse change.
- **Certificat interne** : s'il n'est pas reconnu, démarrer Node.js avec `NODE_EXTRA_CA_CERTS`.
- **Identifiants refusés** : la synchronisation automatique s'arrête aussitôt, pour ne pas bloquer le compte Priority.
- **Taille** : 50 000 articles au maximum, articles inactifs compris.

### Utiliser une base de données de l'entreprise (pas encore programmé)

Le serveur enregistre aujourd'hui dans un fichier JSON. Pour le relier à une base SQL, il faut savoir :

1. Quelle base : SQL Server, PostgreSQL, MySQL, Oracle… et quelle version ?
2. La base remplace-t-elle le fichier du serveur, ou reçoit-elle seulement une copie des inventaires terminés ?
3. Faut-il créer de nouvelles tables, ou écrire dans des tables existantes (lesquelles, quelles colonnes) ?
4. Un compte technique limité à ces tables est-il possible ? Son mot de passe reste sur le serveur, jamais dans l'application ni sur GitHub.
5. La base est-elle joignable depuis la machine où tourne le serveur, et peut-on y installer un pilote npm ?
