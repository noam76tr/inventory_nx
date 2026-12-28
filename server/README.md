# Serveur d'inventaire / Inventory server

**Français** · [English](#english)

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

### Utiliser une base de données de l'entreprise (pas encore programmé)

Le serveur enregistre aujourd'hui dans un fichier JSON. Pour le relier à une base SQL, il faut savoir :

1. Quelle base : SQL Server, PostgreSQL, MySQL, Oracle… et quelle version ?
2. La base remplace-t-elle le fichier du serveur, ou reçoit-elle seulement une copie des inventaires terminés ?
3. Faut-il créer de nouvelles tables, ou écrire dans des tables existantes (lesquelles, quelles colonnes) ?
4. Un compte technique limité à ces tables est-il possible ? Son mot de passe reste sur le serveur, jamais dans l'application ni sur GitHub.
5. La base est-elle joignable depuis la machine où tourne le serveur, et peut-on y installer un pilote npm ?

---

## English

Shares inventories, users and settings between several PCs. No dependency: only Node.js 18 or later.

**Where**: one PC or server that is always on, on the company network, with Node.js LTS. Other PCs only open its address in Chrome or Edge.

On Windows, double-click `server/demarrer_serveur.bat`, press 1 (this PC) or 2 (network) and choose the administrator password on first start. Keep the window open.

Or by hand, from the project folder: use one of the commands above. The administrator password is then stored as a hash.
Then open `http://server-name:3000/settings_multilingue.html` to create the users.

| Variable | Default | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | – | Required on first start only (8 characters minimum) |
| `HOST` | `127.0.0.1` | `0.0.0.0` to accept other PCs |
| `PORT` | `3000` | Port |
| `DATA_DIR` | `server/data` | Data folder |
| `BACKUP_DIR` | `server/data/sauvegardes` | Daily copies (preferably on another disk) |
| `SECURE_COOKIE` | `false` | `true` if the site uses HTTPS |

Before going live:

- **Passwords** are stored hashed (scrypt), never in clear text. The administrator gives a temporary code, replaced by the person at first sign-in; it can be reset, never seen.
- **Plain HTTP** sends passwords in clear text over the network. Before real use, put an HTTPS reverse proxy in front, then set `SECURE_COOKIE=true`. Behind a proxy, the attempt limit (10 failures in 5 minutes per address) is shared by all users.
- **Automatic backup**: one copy per day in `sauvegardes`, the last 30 are kept, on the same disk unless `BACKUP_DIR` is set.
- **Restore a copy**: stop the server, rename `inventory.json`, copy the wanted file in its place as `inventory.json`, start again.
- **Protect the data folder**: it holds the hashed passwords and the inventories.
- **One instance** at a time per data folder. Designed for a small team.
- **Sessions**: one per account, 12 hours at most, closed after inactivity (30 minutes by default), lost on restart.
- **Forgotten administrator password**: stop the server, then double-click `server/nouveau_mot_de_passe_admin.bat` (or run `node server/reset-admin.js`). Data does not change.

### Using a company database (not built yet)

The server currently stores everything in a JSON file. To connect it to a SQL database, we need to know:

1. Which database: SQL Server, PostgreSQL, MySQL, Oracle… and which version?
2. Does the database replace the server's file, or only receive a copy of finished inventories?
3. Should new tables be created, or existing ones used (which ones, which columns)?
4. Is a technical account limited to these tables possible? Its password stays on the server, never in the application or on GitHub.
5. Can the machine running the server reach the database, and can an npm driver be installed there?
