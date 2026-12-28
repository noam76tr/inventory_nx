# Serveur d'inventaire / Inventory server

**Français** · [English](#english)

Partage les inventaires, les utilisateurs et les paramètres entre plusieurs PC. Aucune dépendance : seulement Node.js 18 ou plus.

## Démarrer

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
| `SECURE_COOKIE` | `false` | `true` si le site est en HTTPS |

## À savoir avant une mise en service

- **Les utilisateurs se connectent sans mot de passe**, avec leur seul nom (`prenom.n`). À réserver au réseau interne. C'est le choix retenu ; seul l'administrateur a un mot de passe.
- **HTTP simple** : placer un reverse proxy HTTPS devant, puis mettre `SECURE_COOKIE=true`. Derrière un proxy, la limite d'essais (10 échecs en 5 minutes par adresse) compte pour tous les utilisateurs ensemble.
- **Sauvegarde** : tout est dans `DATA_DIR/inventory.json`. Copier ce fichier régulièrement.
- **Une seule instance** à la fois par dossier de données. Prévu pour une petite équipe.
- Les sessions durent 12 heures et sont perdues au redémarrage.
- **Mot de passe administrateur oublié** : arrêter le serveur, sauvegarder `inventory.json`, puis `node server/reset-admin.js` avec `ADMIN_PASSWORD` défini.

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

First start, from the project folder: use one of the commands above. The administrator password is then stored as a hash.
Then open `http://server-name:3000/settings_multilingue.html` to create the users.

| Variable | Default | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | – | Required on first start only (8 characters minimum) |
| `HOST` | `127.0.0.1` | `0.0.0.0` to accept other PCs |
| `PORT` | `3000` | Port |
| `DATA_DIR` | `server/data` | Data folder |
| `SECURE_COOKIE` | `false` | `true` if the site uses HTTPS |

Before going live:

- **Users sign in without a password**, with their login only (`firstname.l`). Internal network only. This is by design; only the administrator has a password.
- **Plain HTTP**: put an HTTPS reverse proxy in front, then set `SECURE_COOKIE=true`. Behind a proxy, the attempt limit (10 failures in 5 minutes per address) is shared by all users.
- **Backup**: everything is in `DATA_DIR/inventory.json`. Copy this file regularly.
- **One instance** at a time per data folder. Designed for a small team.
- Sessions last 12 hours and are lost on restart.
- **Forgotten administrator password**: stop the server, back up `inventory.json`, then run `node server/reset-admin.js` with `ADMIN_PASSWORD` set.

### Using a company database (not built yet)

The server currently stores everything in a JSON file. To connect it to a SQL database, we need to know:

1. Which database: SQL Server, PostgreSQL, MySQL, Oracle… and which version?
2. Does the database replace the server's file, or only receive a copy of finished inventories?
3. Should new tables be created, or existing ones used (which ones, which columns)?
4. Is a technical account limited to these tables possible? Its password stays on the server, never in the application or on GitHub.
5. Can the machine running the server reach the database, and can an npm driver be installed there?
