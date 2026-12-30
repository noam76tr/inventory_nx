# CLAUDE.md

Inventory entry web app (item, quantity, Stock/Défectueux), French/English. Plain HTML, CSS and JS: no build,
no dependency. Two modes: **PC** (data in the browser) or **server** (`server/server.js`, shared by several PCs).

## Working with the user
- Answer in **French**, simply, without jargon. This file is in English only to use fewer tokens.
- A question = answer only: change nothing until the user asks for it.
- Never invent data, fields or business rules: ask, or say it is an open question.
- After a change: run the check, commit, push to `main` without asking again. Never push if the check fails.
  Still ask before anything that deletes or changes user data, or alters the repository's settings.
- Public repository: no secret, password, token, flow URL or company data in it.

## Saving tokens
**Reading**
- Use the file map below, then `grep -n` the function, then read only those lines. No whole-file reads.
- `i18n.js` and `style_statut_titre.css` are the largest: search them, never print them.
- Limit output: `head`, `cut -c1-200`, `git diff --stat`, `git push -q`.

**Writing**
- Targeted edits, never regenerate a file. Reuse existing functions. No unrelated refactoring.
- Group independent commands and edits before running the checks once.
- CSS: one rule per line. Avoid lines over 300 characters.

**Checking**
- `node tests/check.js` (PC mode), `server.js`, `sessions.js` (passwords, transfer), `sources.js` (catalogue sources) and
  `i18n.js` (missing translations, guides) print only failures: run the five in parallel. Extend them instead of writing throwaway scripts.
- Screenshot only for a visual change: one.

**Answering**
- Result first, short. No code, no recap, no option list when one choice is clearly better.
- Keep this file under 9.5 KB: replace outdated lines, don't pile up. No history here (that is `git log`).

## File map
| File | Role |
|---|---|
| `index.html` | Entry page |
| `appV1_2_corrige.js` | Entry logic, one IIFE |
| `settings_multilingue.html` / `.js` | Settings: `apply`, `collect`, `validate`, `load` |
| `i18n.js` | Translations; `window.InventoryI18n` (`t`, `setLanguage`, `getLanguage`), event `inventory:language` |
| `excel.js` | `.xlsx` writer without dependency: `InventoryExcel.build(sheets, active)` |
| `users.js` | Users and admin rules: `window.InventoryUsers` (`makeLogin`, `signIn`, `setAdminPassword`…) |
| `settings_users.js` / `users.css` | Admin lock and user list of the settings page / sign-in windows |
| `inventories.js` / `settings_inventories.js` | `InventoryList`: ids, names, status, current one / its management in the settings |
| `excel_files.js` | `InventoryFiles`: yearly workbook, chosen folder (IndexedDB handle, Chrome/Edge, HTTPS or `file:`), download |
| `backup.js` | `InventoryBackup`: PC mode, JSON copy of lists + catalog in the chosen folder, offered again when the folder is chosen. Shared folder (`sharedFolder`): the Excel combines every PC's `shared` copy; those are never restored (double count) |
| `shared_users.js` | `InventorySharedUsers`: user list in the shared folder (the reference, written by the admin) |
| `settings_transfer.js` | Export / import of the configuration (no counted items, no password), and its automatic copy in the chosen folder |
| `camera.js` | Phone camera as barcode reader; loads `zxing.min.js` (vendored, never read it) when the browser has no `BarcodeDetector` |
| `catalog.js` / `settings_catalog.js` | `InventoryCatalog`: known items, barcodes / its management in the settings. `catalog_csv.js`: CSV reading, shared with the server |
| `settings_source.js`, `server/catalog_source.js`, `server/sources/` | Catalogue from a server file or Priority: one file per platform. `tests/fake_priority.js`: fake Priority |
| `theme.js` | Light/dark for both pages and sign-in windows (`data-theme-toggle` buttons); choice per device |
| `style_statut_titre.css` / `settings.css` | Styles of the entry / settings page |
| `config.js` | `CONFIG`: default inventory id, `SERVER` (`null` = PC mode; the server sends its own version) |
| `store.js` / `sync.js` | `InventoryStore`: localStorage or server sync / `diff` and `apply` of rows, shared with the server |
| `popup.js` | `InventoryPopup` (`ask`, `input`, `tell`, `open`): the only popup, style in `users.css`. Never `alert`/`confirm`/`prompt` |
| `session.js` / `settings_sessions.js` | Server mode: life signs, idle warning, closed-session message / signed-in list |
| `transfer.js` / `settings_backup.js` | Full PC backup and its import (`plan`), shared with the server / its settings section |
| `server/server.js`, `passwords.js` | API, sessions, static files; `server/README.md` is the IT note |
| `README`, `INSTALLATION`, `NOUVEAUTES`, `server/README` | `.md` = FR, `.en.md` = EN: same content, change both |

`appV1_2_corrige.js`: `readJSON` `writeJSON` `persist` · `validateForm` `addOrUpdate` `startEdit` · `render` `deleteRow` `reset` ·
`exportCSV` `exportExcel` `importJSON` · `applySettings` `loadInventory` `cleanRows` `bindSignIn` `init`.

## localStorage keys
- `inventory_settings_v1`: all settings (JSON)
- `inventory_data:<id>`: rows of one inventory. `inventory_data`: old key, read once for migration
- `inventory_list`: `{ current, items: [{ id, name, status, tab? }] }`. sessionStorage `inventory_choice`: inventory shown in this tab
- `inventory_catalog`: `{ mode, items: [{ article, name, barcode, inactive? }] }`, mode `warn` (default) / `block` / `off`
- `inventory_language` (`fr`/`en`) and `inventory_theme` (`light`/`dark`): win over the settings
- `inventory_users`: `[{ first, last, login, role, active, rights? }]`. `inventory_admin`: `{ salt, hash }` (PBKDF2)
- sessionStorage `inventory_session` (login) and `inventory_admin_session`: end with the tab

Rows and settings go through `InventoryStore`; only language and theme use localStorage directly.
Never rename a key or change the row shape without a migration: users would lose their data.

## What else to change
- **Text**: the key is the exact French text, punctuation included. Add it to `translations.en`; use `tr('…')` in JS.
  Text built in JS must be rebuilt in the `inventory:language` listener.
- **Setting**: field with a `name` in the settings page (saved automatically) + same default in `defaults` of the
  app + `settings.<name>` + translation.
- **Rows**: write with `persist()` or `writeJSON()`, announce success only if it returns `true`. Validate in `cleanRows`.

## Rules
- Show user input with `textContent`, never `innerHTML`.
- `type` is stored as `Stock` or `Défectueux`; only the display is translated.
- JSON = full backup `{ inventaireId, articles }`, import **replaces** the list. CSV = current list only.
  Excel = one file per year (`excelName`, `{annee}`), one tab per inventory, rebuilt in full each time. Neither is re-importable.
  CSV: language of the person. Excel (shared): setting `exportLanguage` (`en` by default). A folder file changed by someone else is copied before being replaced.
- Keep the HTML `id`s used by the JS. UTF-8 files. Load `i18n.js` before the page script.

- Each inventory has its status; `closed`/`archived` = read-only (`isLocked`, `applyLock`): new editing features must respect it.
- Users: login `first.l`, more letters if taken (`marie.m`, `marie.mo`), then a number. Server mode: password per user (`db.passwords`, hashed, temporary code first).
  PC mode: no user password. Sign-in is asked once an active user exists. Rows get `createdBy` / `modifiedBy`.
- An inventory that contains items can never be deleted.
- "Reset to zero" after export archives the inventory and starts its continuation (`tab` = same Excel tab, quantities added). Server: admin only.
- PC mode: every change is written at once; other tabs follow through the `storage` event. Never write the list on page exit.
- Settings: admin (password) changes them, a `user` has no access, a signed-in `leader` sees them read-only except their `rights` (`users`: plain users only, `inventories`: no deletion, `catalog`), given by the admin and checked by the server (`may`). User sign-in ends the admin session.
- Every setting has `form="settingsForm"` and can sit in any section; the save bar shows only after a change.
- After each merge, send the user a zip of the site files (`PAGES` in `server/server.js` + README.md).
- New version: badge in `settings_multilingue.html`, first line of `i18n.js`, `style_statut_titre.css`, `appV1_2_corrige.js`, and `NOUVEAUTES.md`.
- `role` `leader`/`user`; setting `entryAccess` `all`/`leaders` decides who may enter items.
- Server sessions: in memory, one per account (`only`), `seen` (2 min) / `active` (`idleMinutes`), end reasons in `ended`. Unsent rows wait in `inventory_unsent`.
- Admin password chosen on first opening. In PC mode this is **not real security**: never present it as such.
  Forgotten password: remove `inventory_admin` from localStorage (never clear the site data: inventories are there).
- Server mode: every rule must also be checked in `server/server.js` (never trust the browser). Quantities travel as
  differences so that two people can count the same item. A new public file must be added to `PAGES`.
- Catalogue source: read-only (GET), never deletes (`inactive`), never touches rows, keeps the last list on failure. Credentials only in
  `identifiants.json` (data folder): never in `db`, a reply, a log or a backup.
- Language: `db.languages` per login (server), else `inventory_language`. Code comments in English.
- `useServer` + `serverUrl` (PC mode): the entry page redirects to the server, or locks if it does not answer.

## Not built yet
Company SQL database through the server: waiting for the IT answers listed in `server/README.md`.
Shown disabled with a `<em class="soon">` badge. When building one, remove both and
adjust `tests/check.js`: SharePoint, PDF export, Spanish/German/Hebrew, send button (`#sendBtn`).
