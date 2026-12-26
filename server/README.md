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

- **Les utilisateurs se connectent sans mot de passe**, avec leur seul nom (`prenom.n`). À réserver au réseau interne. Une connexion Microsoft ou un mot de passe par utilisateur reste à décider.
- **HTTP simple** : placer un reverse proxy HTTPS devant, puis mettre `SECURE_COOKIE=true`. Derrière un proxy, la limite d'essais (10 échecs en 5 minutes par adresse) compte pour tous les utilisateurs ensemble.
- **Sauvegarde** : tout est dans `DATA_DIR/inventory.json`. Copier ce fichier régulièrement.
- **Une seule instance** à la fois par dossier de données. Prévu pour une petite équipe.
- Les sessions durent 12 heures et sont perdues au redémarrage.
- **Mot de passe administrateur oublié** : arrêter le serveur, sauvegarder `inventory.json`, puis `node server/reset-admin.js` avec `ADMIN_PASSWORD` défini.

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

- **Users sign in without a password**, with their login only (`firstname.l`). Internal network only. Microsoft sign-in or a password per user is still to be decided.
- **Plain HTTP**: put an HTTPS reverse proxy in front, then set `SECURE_COOKIE=true`. Behind a proxy, the attempt limit (10 failures in 5 minutes per address) is shared by all users.
- **Backup**: everything is in `DATA_DIR/inventory.json`. Copy this file regularly.
- **One instance** at a time per data folder. Designed for a small team.
- Sessions last 12 hours and are lost on restart.
- **Forgotten administrator password**: stop the server, back up `inventory.json`, then run `node server/reset-admin.js` with `ADMIN_PASSWORD` set.
