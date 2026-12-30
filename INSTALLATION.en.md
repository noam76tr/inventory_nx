# Install, transfer, go back

[Français](INSTALLATION.md) · **English**

For Windows, with Chrome or Edge. Simple rule: **never delete the old folder** and **do not clear the browser's data**.

## 1. Back up your data

In the application you use today:

1. Open **⚙ → Backup and transfer → Make a full backup**. A file is downloaded.
2. This section does not exist (V2.5 or older)? Go to step 2, then make the backup **as soon as the new version is open**: it reads the same data.
   In the meantime, for each inventory, click **Export (JSON)** and **Export (Excel)** in the entry page.
3. Copy these files to a USB stick or a network folder.
4. With the server: stop it (Ctrl + C in its window), then copy the whole `server/data` folder.

## 2. Install the new version, without a server

1. Close all the tabs of the application.
2. Rename the old folder, for example `inventory_nx_old`. Keep it.
3. Right-click the zip file, then **Extract all**.
4. Put the new `inventory_nx` folder **in the same place and with the same name** as the old one.
5. Open `index.html` with **the same browser** as before.
6. Check the version number in ⚙, the number of items, the users and the catalog.
7. Make a backup in **⚙ → Backup and transfer**, then click **Check a backup**.

## 3. Install the new version, with the server

1. Stop the server and copy `server/data` (step 1).
2. Extract the zip to a new folder.
3. Copy the old `server/data` folder into the new `server` folder.
4. Double-click `server/demarrer_serveur.bat`.
5. Open the address shown and check the lists and the users.

The first installation of the server is explained in the [server guide](server/README.en.md).

## 4. Transfer the data of a PC to the server

1. On the PC, open the application **by double-clicking `index.html`**, as usual.
2. **⚙ → Backup and transfer → Make a full backup**.
3. Then open **the address of the server** (on the server's PC: `http://localhost:3000`) and sign in as administrator.
4. **⚙ → Backup and transfer → Choose a PC backup**, then choose the file.
5. Read the differences shown, then accept. The application then compares the numbers before and after.
6. Do the same for each PC. Importing the same file twice never counts an item twice.
7. Give each user a temporary code: **⚙ → Users**.

The data also stays in the browser of the PC: nothing is deleted.

## 5. Go back to the previous version

**Without a server**
1. Close the tabs, rename the new folder, then give the old one its original name.
2. Open `index.html`: the old version reads the same data, including what was entered in the meantime.

**With the server**
1. Stop the server.
2. To keep what was entered in the meantime, copy the `server/data` folder of the new version into the old one. To return to the earlier state, leave the old `server/data` folder.
3. Start the server from the old folder.

Version 2.5 and older do not know user passwords. Version 2.6 does not know inactive items or catalog sources: it keeps the last list, but changing the catalog there makes inactive items active again.

**Lost or damaged data**
- Without a server: **⚙ → Backup and transfer → Check a backup**, choose the file from step 1, then **Restore this backup**.
- With the server: stop it, rename `server/data/inventory.json`, copy a file from `server/data/sauvegardes` in its place as `inventory.json`, then start again.
