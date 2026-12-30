# Inventory server

[Français](README.md) · **English**

Shares inventories, users and settings between several PCs. No dependency: only Node.js 18 or later.

## Where to install it

One PC or server that is always on, on the company network, with Node.js LTS. Other PCs only open its address in Chrome or Edge.

For a trial, your own PC is enough.

## Start

On Windows, double-click `server/demarrer_serveur.bat`, press 1 (this PC) or 2 (network) and choose the administrator password on first start. Keep the window open. For real use, the IT department can run the same command as a Windows service and open port 3000 in the firewall.

Or by hand, from the project folder: the administrator password is given once, then stored as a hash.

```powershell
$env:ADMIN_PASSWORD="a-password"; $env:HOST="0.0.0.0"; node server/server.js
```

```bash
ADMIN_PASSWORD='a-password' HOST=0.0.0.0 node server/server.js
```

Then open `http://server-name:3000/settings_multilingue.html` to create the users.

| Variable | Default | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | – | Required on first start only (8 characters minimum) |
| `HOST` | `127.0.0.1` | `0.0.0.0` to accept other PCs |
| `PORT` | `3000` | Port |
| `DATA_DIR` | `server/data` | Data folder |
| `BACKUP_DIR` | `server/data/sauvegardes` | Daily copies (preferably on another disk) |
| `CATALOG_DIR` | `server/data/catalogue` | Folder of the CSV catalog, if the source is "File on the server" |
| `SECURE_COOKIE` | `false` | `true` if the site uses HTTPS |

## Before going live

- **Passwords** are stored hashed (scrypt), never in clear text. The administrator gives a temporary code, replaced by the person at first sign-in; it can be reset, never seen.
- **Plain HTTP** sends passwords in clear text over the network. Before real use, put an HTTPS reverse proxy in front, then set `SECURE_COOKIE=true`. Behind a proxy, the attempt limit (10 failures in 5 minutes per address) is shared by all users.
- **Automatic backup**: one copy per day in `sauvegardes`, the last 30 are kept, on the same disk unless `BACKUP_DIR` is set.
- **Restore a copy**: stop the server, rename `inventory.json`, copy the wanted file in its place as `inventory.json`, start again.
- **Protect the data folder**: it holds the hashed passwords and the inventories.
- **One instance** at a time per data folder. Designed for a small team.
- **Sessions**: one per account, 12 hours at most, closed after inactivity (30 minutes by default), lost on restart.
- **Forgotten administrator password**: stop the server, then double-click `server/nouveau_mot_de_passe_admin.bat` (or run `node server/reset-admin.js`). Data does not change.

## Catalog from a file on the server or from Priority

Settings: ⚙ → Item catalog, as administrator.

- **File**: a CSV `Item ; Name ; Barcode` in `CATALOG_DIR`. Only the file name is chosen in the application.
- **Priority**: read-only (GET requests of the OData REST API). HTTPS is required, except on the machine itself.
- **To be prepared by IT**: service address (up to `tabula.ini`), company, access token (PAT) of an account limited to reading, form open to the API (`LOGPART` at first), field names, and network access from the server to Priority.
- **Credentials**: in `identifiants.json`, in the data folder. They are neither hashed nor encrypted, because the server must send them to Priority: restrict access to this folder. They are not in the backups, the logs or the page. They are forgotten if the address changes.
- **Internal certificate**: if it is not recognized, start Node.js with `NODE_EXTRA_CA_CERTS`.
- **Refused credentials**: automatic synchronization stops at once, so that the Priority account is not locked.
- **Size**: 50,000 items at most, inactive items included.

### Using a company database (not built yet)

The server currently stores everything in a JSON file. To connect it to a SQL database, we need to know:

1. Which database: SQL Server, PostgreSQL, MySQL, Oracle… and which version?
2. Does the database replace the server's file, or only receive a copy of finished inventories?
3. Should new tables be created, or existing ones used (which ones, which columns)?
4. Is a technical account limited to these tables possible? Its password stays on the server, never in the application or on GitHub.
5. Can the machine running the server reach the database, and can an npm driver be installed there?
