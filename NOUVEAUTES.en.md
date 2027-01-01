# What is new

[Français](NOUVEAUTES.md) · **English**

## Version 2.7 (in preparation)

**French and English**
- With the server, the chosen language follows the person on every PC. Without a server, it stays in the browser.
- The language of the Excel tab and the CSV is chosen for each inventory, when it is created (English by default), whatever the language of the interface. One file can therefore have tabs in French and in English.
- This language can change while the inventory is empty, then it is locked. A list reset to zero keeps the language of its tab. Existing inventories stay as they were.
- The server window, the guides and this list are in both languages.

**Entry page**
- Item field: a click or an arrow opens the catalog list. It is filtered while typing, by number, description or barcode. Choose with the mouse, a finger or the keyboard (arrows, Enter, Escape).
- An exact number or barcode chooses the item at once: its description is shown and the cursor goes to the quantity. On the keyboard, if a longer number exists (P-10 and P-100), the application waits for Enter or a choice. Same with a scanner and with the camera; auto-add after scan does not change.
- A code scanned by mistake in the quantity is refused.
- A single menu to export and import. Administrator: everything. Team leader: Excel, Excel folder and CSV. User: nothing. No user created: everything.
- For a user, "Save" stores the list, without updating the Excel file.
- The "Send (soon)" button is hidden as long as it does nothing.

**Excel**
- Each tab has two tables side by side: Catalog and Not in the catalog, with one line per item, the stock, the defective and the total. Outside the catalog, you also see who added the item and the last date.
- The tabs are named by the date of the inventory (2027-01-01, then (2), (3) on the same day) and sorted by date. Without a date in the ID, the tab has the ID as its name.
- Font size 12 everywhere, wide columns, frozen titles, landscape printing one page wide.

**Catalog source, with the server** (⚙ → Item catalog)
- Three choices: local file, CSV file on the server, or Priority.
- Priority is only read: the application never writes to it. The credentials stay on the server, in a separate file, out of the backups.
- "Test the connection" button, manual or automatic synchronization, date and result of the last one.
- The changes are shown before the first synchronization, and when many items are gone.
- A missing item becomes inactive: it is no longer suggested, but can still be counted, with a warning. Nothing is deleted and no quantity changes.
- If the source fails, the last catalog is kept.

**Still to check**
- The connection to a real Priority: only tested with a fake server, based on the official documentation.

## Version 2.6 (30 December 2026)

**With the server**
- One password per user, stored hashed. The administrator gives a temporary code, to be changed at first sign-in. They can reset it, never see it.
- One session per account: "You are already signed in elsewhere", with "Continue here" or "Cancel". Several tabs of the same browser count as one session.
- After a session closed elsewhere or by inactivity, the login is already filled in; the password is always asked.
- Automatic sign-out after inactivity, adjustable (30 minutes by default), with a warning 1 minute before.
- New "Connections" section: list of signed-in people, with a button to sign them out.
- A clear message when a session is closed. Entries not sent yet are kept, and sent the next time the same person signs in.
- Automatic backup every day, the last 30 are kept.
- Start on Windows with a double-click, and a tool for a forgotten administrator password.

**With or without the server**
- New "Backup and transfer" section: full backup of a PC, check, restore, and import on the server with the differences shown first.
- All popups have the same style; those of the browser were replaced.

**Still to check**
- Manual trial no. 13: a session without any sign of life for 2 minutes is no longer considered active. Checked by the automatic tests, not yet by hand in Chrome and Edge.

**Good to know**
- Without a server: no user password and no session management.
- Before real use of the server, an HTTPS address is needed (see `server/README.en.md`).
