# inventory_nx

[Français](README.md) | **English**

A web app for quick inventory entry, in French and English.
It runs directly in the browser, with nothing to install.

Version 2.6: [see what is new](NOUVEAUTES.en.md) · [install, transfer, go back](INSTALLATION.en.md).

## Features

- Add, edit, delete and search for items
- Mark each item as **Stock** or **Defective**
- Add up quantities when the same item is entered twice with the same type
- Save the list in the browser
- Export to Excel: one file per year, with one tab per inventory of that year, named by its date, in English or French (choice per inventory, locked as soon as it holds an item)
- See two tables side by side in each tab: items of the catalog, and items not in the catalog with who added them and when
- Choose the folder of the Excel files (Chrome or Edge): they are saved there for each new inventory and with **Save**
- Share between several PCs with an optional server ([server guide](server/README.en.md))
- Choose who can enter items: all users, or team leaders only
- Give a team leader administration rights: regular users, inventories, catalog
- Create users (`firstname.l`), who sign in without a password (⚙ → Users)
- Keep the settings for the administrator, who chooses a password when ⚙ is first opened
- Export the displayed list as JSON (backup) or CSV, with the **Export and import** menu
- Limit this menu by role: everything for the administrator; Excel, Excel folder and CSV for a team leader; nothing for a user
- Import a JSON backup
- Scan barcodes with a USB or Bluetooth scanner: the item is chosen and the cursor goes to the quantity. To add it without touching anything: ⚙ → Barcode scanning → Auto-add after scan
- Keep a list of known items (⚙ → Item catalog): a list to choose from in the Item field, unknown numbers flagged or refused, barcodes linked to items
- After the Excel export, reset the list to zero: the rest is added to the same tab, and quantities of the same number are summed
- With the server: fill the catalog from a file on the server or from Priority, read-only (⚙ → Item catalog)
- With the server: password per user, one session per account, automatic sign-out, list of signed-in people and daily backup
- Make a full backup of a PC, check it, restore it and import it to the server (⚙ → Backup and transfer)
- Keep an automatic backup copy of the lists in the Excel folder (without a server), and restore it
- Combine the lists of several PCs in one Excel file through a shared folder, without a server (⚙ → Inventories → Shared with other PCs)
- Scan with the phone's camera (⚙ → Barcode scan), at an HTTPS address
- Export the configuration of one PC and import it on the others (⚙ → Copy the configuration); it is also copied to the Excel folder, to restore it if the browser is cleared
- Manage several inventories (⚙ → Inventories) and switch between them on the entry page
- Close or archive each inventory: the list can still be viewed and exported, but no longer changed
- Change the language (French / English), theme (light / dark) and colors

## How to use it

1. Download the project: **Code → Download ZIP**, then extract the folder.
2. Open `index.html` in a browser.
3. Enter the item, quantity and type, then press **Enter**.

Use the ⚙ button to open the settings. The app starts in French: choose **English** from the list at the top of the page.

## Where is the data?

Without a server, items and settings stay in the browser of the device you are using.
They are never sent to GitHub. With the server, they are saved on it and shared. Without a server:

- Another browser or another PC will not show the same list.
- Clearing the browser's data also deletes the inventory.
- Moving the app folder can make the displayed list disappear.
- To keep a copy or switch PCs: **Export (JSON)**, then **Import (JSON)** on the other device. Importing replaces the displayed list.
- Users and the administrator password also exist only in this browser. They prevent mistakes, but do not protect against someone who has access to the PC.

## Files

| File | Purpose |
|---|---|
| `index.html` | Entry page |
| `appV1_2_corrige.js` | Entry page logic |
| `style_statut_titre.css` | Entry page styles |
| `settings_multilingue.html` | Settings page |
| `settings_multilingue.js` | Settings page logic |
| `settings.css` | Settings page styles |
| `excel.js` | Creates the Excel file |
| `excel_files.js` | Content and folder of the Excel files |
| `backup.js` | Automatic backup copy in that folder |
| `users.js`, `settings_users.js`, `users.css` | Users, administrator and sign-in |
| `i18n.js` | French / English translations |
| `article_picker.js` | Catalog list under the Item field |
| `catalog_csv.js`, `settings_source.js` | Reading of a CSV catalog, catalog source |
| `README.en.md`, `INSTALLATION.en.md`, `NOUVEAUTES.en.md` | Overview, installation and what is new (in French: `.md`) |
| `config.js`, `store.js`, `sync.js` | Saving on this PC or on the server |
| `server/` | Optional server and its guide |
| `tests/` | Automatic checks (require Playwright) |
| `CLAUDE.md` | Technical guide for Claude Code |

## Not available yet

These options are displayed with a "Soon" badge and cannot be used yet:

- Sending to SharePoint and Power Automate
- PDF export
- Spanish, German and Hebrew

## Latest fixes

- The Status, Language and Theme lists are no longer empty when the settings are first opened.
- The "＋ Add" button follows language changes.
- The "Application ready" message is translated into English.
- A failed save is no longer hidden by a success message.
