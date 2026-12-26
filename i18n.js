/* Inventaire i18n V1.2 - FR/EN, no network or dependencies. */
(() => {
  'use strict';
  const translations = {
    // Francais : seulement les textes affiches differemment de leur cle.
    fr: {
      "Langue mémorisée. La traduction complète sera ajoutée ultérieurement.": "Langue changée.",
      "Nouveau inventaire": "Nouvel inventaire"
    },
    en: {
      'GESTION D\'INVENTAIRE':'INVENTORY MANAGEMENT','Inventaire des articles':'Item inventory',
      'Statut':'Status','Ouvert':'Open','Fermé':'Closed','Archivé':'Archived',
      'Langue':'Language','Changer le thème':'Toggle theme','Paramètres':'Settings','Ouvrir les paramètres':'Open settings',
      'SAISIE RAPIDE':'QUICK ENTRY','Ajouter un article':'Add an item',
      "Renseignez les trois champs, puis ajoutez l'article à votre liste.":'Complete the three fields, then add the item to your list.',
      '↵ Entrée pour ajouter':'↵ Enter to add','Article':'Item','Quantité':'Quantity','Type':'Type',
      'Stock':'Stock','Défectueux':'Defective','＋ Ajouter':'＋ Add','Enregistrer modification':'Save changes',
      'LISTE EN COURS':'CURRENT LIST','Articles ajoutés':'Added items','Actions':'Actions',
      "Les articles restent modifiables avant l'envoi.":'You can edit items before submitting.',
      'Application prête':'Application ready','Réinitialiser':'Reset','Sauvegarder':'Save',
      'Exporter':'Export','Envoyer (bientôt)':'Submit (soon)','Bientôt':'Soon',
      "La saisie est bloquée : cet inventaire est fermé ou archivé. Pour la rouvrir, mettez le statut sur Ouvert dans les paramètres ⚙.":"Entry is locked: this inventory is closed or archived. To reopen it, set the status to Open in the settings ⚙.",
      'Confirmation':'Confirmation','Annuler':'Cancel','Confirmer':'Confirm',
      'Ex. A1001':'e.g. A1001','⌕ Rechercher un article…':'⌕ Search for an item…',
      'Modifier':'Edit','Supprimer':'Delete',
      'Saisissez un numéro d’article.':'Enter an item number.',
      'Saisissez un entier supérieur à 0.':'Enter a positive whole number.',
      'Choisissez un type valide.':'Choose a valid type.',
      'Corrigez les champs signalés en rouge.':'Correct the fields highlighted in red.',
      'Ligne modifiée.':'Row updated.','Article ajouté.':'Item added.',
      'Quantité ajoutée à l’article existant.':'Quantity added to existing item.',
      'Modification en cours.':'Editing row.','Ligne supprimée.':'Row deleted.',
      'Liste réinitialisée.':'List reset.','Export JSON terminé.':'JSON export complete.',
      'Aucune ligne à exporter.':'No rows to export.',
      'Liste sauvegardée sur cet appareil.':'List saved on this device.',
      'Impossible de sauvegarder localement. Vérifiez le stockage du navigateur.':'Unable to save locally. Check browser storage.',
      'Cette ligne n’existe plus.':'This row no longer exists.',
      'Langue mémorisée. La traduction complète sera ajoutée ultérieurement.':'Language changed.',
      'Vider toute la liste locale de cet inventaire ?':'Clear the entire local inventory list?',
      'Quantité totale trop grande.':'Total quantity is too large.',
      'Configuration':'Configuration','Personnalisez le fonctionnement de votre application d’inventaire.':'Customize how your inventory application works.',
      'Général':'General','Inventaires':'Inventories','Catalogue articles':'Item catalog',
      'Scan code-barres':'Barcode scanning','Langues':'Languages','SharePoint':'SharePoint','Exports':'Exports','Apparence':'Appearance',
      '← Retour à l’inventaire':'← Back to inventory',
      'Enregistrer les paramètres':'Save settings','Valeurs par défaut':'Restore defaults',
      'Modifications non enregistrées':'Unsaved changes',
      'Paramètres chargés':'Settings loaded','Paramètres enregistrés sur cet appareil.':'Settings saved on this device.',
      'Langue par défaut':'Default language','Quantité par défaut':'Default quantity',
      'Thème':'Theme','Clair':'Light','Sombre':'Dark','Couleur principale':'Primary color',
      'Couleur Stock':'Stock color','Couleur Défectueux':'Defective color',
      'Ligne sélectionnée':'Selected row',
      'Tester la connexion':'Test connection',
      'Saisie libre':'Free entry','Nom de l’inventaire':'Inventory name',
      'Description':'Description','Identifiant de l’inventaire':'Inventory ID',
      'Nom de la liste catalogue':'Catalog list name',
      'URL du site SharePoint':'SharePoint site URL',
      'Liste des inventaires':'Inventory list','Liste catalogue':'Catalog list',
      'Nouveau inventaire':'New inventory',
      "Inventaire": "Inventory",
      "Configuration V1.0": "Configuration V1.0",
      "← Retour à l'inventaire": "← Back to inventory",
      "Personnalisez le fonctionnement de votre application d'inventaire.": "Customize how your inventory app works.",
      "Les paramètres sont enregistrés localement dans ce navigateur. La synchronisation SharePoint sera ajoutée ultérieurement.": "Settings are saved locally in this browser. SharePoint synchronization will be added later.",
      "Options de saisie et de sauvegarde.": "Entry and saving options.",
      "Sauvegarde locale automatique": "Automatic local saving",
      "Conserver les listes non envoyées sur cet appareil.": "Keep unsent lists on this device.",
      "Recherche rapide": "Quick search",
      "Afficher le champ de recherche dans la liste.": "Show the search field above the list.",
      "Modification avant envoi": "Edit before submission",
      "Autoriser les corrections de la liste locale.": "Allow corrections to the local list.",
      "Confirmation avant suppression": "Confirm before deletion",
      "Demander confirmation avant de retirer un article.": "Ask for confirmation before deleting an item.",
      "Confirmation avant réinitialisation": "Confirm before reset",
      "Éviter l'effacement accidentel de la liste.": "Prevent accidental clearing of the list.",
      "+ Nouvel inventaire": "+ New inventory",
      "Pour un lecteur USB ou Bluetooth qui écrit comme un clavier.": "For a USB or Bluetooth scanner that types like a keyboard.",
      "Dès qu'un code est scanné dans le champ Article, il est ajouté avec la quantité et le type affichés.": "As soon as a code is scanned into the Item field, it is added with the displayed quantity and type.",
      "▥ Scan activé":"▥ Scan on",
      "Ajout automatique après scan": "Auto-add after scan",
      "Focus automatique sur Article": "Auto-focus Item",
      "Revenir dans le champ après chaque ajout.": "Return to the item field after each addition.",
      "Choisissez la langue de l'interface.": "Choose the interface language.",
      "Le français et l'anglais sont disponibles. D'autres langues viendront plus tard.": "French and English are available. Other languages will come later.",
      "SharePoint et Power Automate": "SharePoint and Power Automate",
      "Paramètres de connexion, sans secrets ni mots de passe.": "Connection settings, without passwords or secrets.",
      "Aucune connexion réelle n'est effectuée en V1.0. Ne renseignez jamais de mot de passe, de jeton d'accès ou d'URL de flux contenant une clé secrète dans cette page.": "No live connection is made in V1.0. Never enter passwords, access tokens or secret-bearing flow URLs here.",
      "Exports et rapports": "Exports and reports",
      "Choisissez les boutons d'export affichés.": "Choose which export buttons are shown.",
      "Un onglet par inventaire.": "One tab per inventory.",
      "Rapports imprimables.": "Printable reports.",
      "Export des lignes.": "Export rows.",
      "Importer (JSON)": "Import (JSON)",
      "Exporter (JSON)": "Export (JSON)",
      "Exporter (Excel)": "Export (Excel)",
      "La liste sert dès qu'elle contient un article : les numéros sont proposés pendant la saisie, et un code-barres scanné est remplacé par son numéro d'article.": "The list is used as soon as it contains one item: item numbers are suggested while typing, and a scanned barcode is replaced by its item number.",
      "Fichier CSV, une ligne par article : Article ; Désignation ; Code-barres. Dans Excel : Enregistrer sous, puis CSV.": "CSV file, one line per item: Item; Description; Barcode. In Excel: Save As, then CSV.",
      "La liste de vos articles connus.": "The list of your known items.",
      "Si un numéro n'est pas dans la liste": "If a number is not in the list",
      "L'accepter et le signaler": "Accept it and flag it",
      "Le refuser": "Refuse it",
      "L'accepter sans rien dire": "Accept it silently",
      "Désignation": "Description",
      "Code-barres": "Barcode",
      "Enregistrer l'article": "Save the item",
      "Reprendre les articles des inventaires": "Take the items from the inventories",
      "Importer (CSV)": "Import (CSV)",
      "Rechercher un article": "Search for an item",
      "{n} article(s)": "{n} item(s)",
      "(les 100 premiers sont affichés)": "(the first 100 are shown)",
      "Article retiré de la liste.": "Item removed from the list.",
      "Réglage enregistré.": "Setting saved.",
      "Ce code-barres est déjà utilisé par un autre article.": "This barcode is already used by another item.",
      "Article enregistré.": "Item saved.",
      "{n} article(s) ajouté(s) depuis les inventaires.": "{n} item(s) added from the inventories.",
      "Import terminé : {n} nouvel(s) article(s).": "Import complete: {n} new item(s).",
      "{n} code(s)-barres déjà utilisé(s) ont été ignorés.": "{n} barcode(s) already in use were ignored.",
      "Aucun article trouvé. Choisissez un fichier CSV : Article ; Désignation ; Code-barres.": "No items found. Choose a CSV file: Item; Description; Barcode.",
      "Ce numéro n’est pas dans le catalogue.": "This number is not in the catalog.",
      "⚠ Inconnu": "⚠ Unknown",
      "Enregistré, mais {article} n’est pas dans le catalogue : vérifiez le numéro.": "Saved, but {article} is not in the catalog: check the number.",
      "Import refusé : le fichier contient des numéros absents du catalogue.": "Import refused: the file contains numbers missing from the catalog.",
      "Refusé : ce numéro n’est pas dans le catalogue.": "Refused: this number is not in the catalog.",
      "Avec le statut Fermé ou Archivé, la liste reste visible et exportable, mais ne peut plus être modifiée. Un inventaire archivé n'est plus proposé dans la page de saisie.": "With the Closed or Archived status, the list can still be viewed and exported, but no longer changed. An archived inventory is no longer offered on the entry page.",
      "Créer un inventaire et choisir celui en cours.": "Create an inventory and choose the current one.",
      "Changer d'inventaire": "Switch inventory",
      "En cours": "Current",
      "Mettre en cours": "Make current",
      "Renommer": "Rename",
      "Statut changé.": "Status changed.",
      "Inventaire en cours changé.": "Current inventory changed.",
      "Nom changé.": "Name changed.",
      "Inventaire supprimé.": "Inventory deleted.",
      "Inventaire créé. Il est maintenant en cours.": "Inventory created. It is now the current one.",
      "Cet identifiant existe déjà.": "This ID already exists.",
      "Refusé : cet inventaire contient des articles.": "Refused: this inventory contains items.",
      "Échec de sauvegarde : la liste n’a pas été modifiée.": "Save failed: the list was not changed.",
      "Refusé : cet inventaire n’existe plus. Rechargez la page.": "Refused: this inventory no longer exists. Reload the page.",
      "Chacun peut passer du mode clair au mode sombre avec le bouton ☾, sur son appareil. Les couleurs s'appliquent à la prochaine ouverture de l'inventaire, en mode clair.": "Everyone can switch between light and dark mode with the ☾ button, on their own device. Colors apply the next time you open the inventory, in light mode.",
      "Thème par défaut": "Default theme",
      "Nouveau mot de passe": "New password",
      "Mot de passe administrateur changé.": "Administrator password changed.",
      "Première ouverture : choisissez le mot de passe administrateur. Il sera demandé pour ouvrir les paramètres.": "First opening: choose the administrator password. It will be required to open the settings.",
      "Serveur": "Server",
      "Partager les inventaires entre plusieurs PC.": "Share inventories between several PCs.",
      "Vous utilisez le serveur : les inventaires, les utilisateurs et les paramètres sont partagés entre tous les PC.": "You are using the server: inventories, users and settings are shared between all PCs.",
      "Utiliser le serveur de l'entreprise": "Use the company server",
      "Désactivé : les données restent dans ce navigateur.": "Off: data stays in this browser.",
      "Adresse du serveur": "Server address",
      "Tester le serveur": "Test the server",
      "Test en cours…": "Testing…",
      "Serveur trouvé.": "Server found.",
      "Aucun serveur d’inventaire à cette adresse.": "No inventory server at this address.",
      "Le service informatique installe le serveur et donne son adresse. L'application s'ouvrira alors directement sur le serveur. Les inventaires de ce navigateur ne sont pas envoyés : exportez-les d'abord en JSON.": "The IT department installs the server and gives its address. The app will then open directly on the server. Inventories in this browser are not sent: export them as JSON first.",
      "Paramètres enregistrés sur le serveur.": "Settings saved on the server.",
      "Échec de sauvegarde : le serveur a refusé ou ne répond pas.": "Save failed: the server refused or is not responding.",
      "L’adresse du serveur doit commencer par http:// ou https://.": "The server address must start with http:// or https://.",
      "Qui peut saisir": "Who can enter items",
      "Tous les utilisateurs": "All users",
      "Seulement les chefs d'équipe": "Team leaders only",
      "Rôle": "Role",
      "Chef d'équipe": "Team leader",
      "Changer le rôle": "Change role",
      "La saisie est réservée aux chefs d’équipe.": "Entry is restricted to team leaders.",
      "Trop d’essais. Attendez 5 minutes.": "Too many attempts. Wait 5 minutes.",
      "Le serveur ne répond pas.": "The server is not responding.",
      "Le serveur ne répond pas : la saisie est bloquée. Rechargez la page dans un moment, ou vérifiez son adresse dans les paramètres ⚙.": "The server is not responding: entry is locked. Reload the page in a moment, or check its address in the settings ⚙.",
      "Refusé : cet inventaire est fermé.": "Refused: this inventory is closed.",
      "Refusé : reconnectez-vous.": "Refused: sign in again.",
      "Le serveur a refusé cette modification.": "The server refused this change.",
      "Le serveur ne répond pas. Gardez cette page ouverte : l’envoi reprendra tout seul.": "The server is not responding. Keep this page open: sending will resume by itself.",
      "Un fichier Excel par année, avec un onglet par inventaire de cette année. {annee} est remplacé par l'année. L'année vient de l'identifiant de l'inventaire (INV-2026-12-08 : 2026), sinon de la date de saisie.": "One Excel file per year, with one tab per inventory of that year. {annee} is replaced by the year. The year comes from the inventory ID (INV-2026-12-08: 2026), otherwise from the entry date.",
      "Nom de l'inventaire": "Inventory name",
      "Nom du fichier Excel": "Excel file name",
      "Année du fichier Excel": "Year of the Excel file",
      "Export Excel {annee} terminé : {n} inventaire(s).": "Excel export {annee} complete: {n} inventory(ies).",
      "Déconnexion": "Sign out",
      "Connexion": "Sign in",
      "Votre prénom, un point, puis le début de votre nom.": "Your first name, a dot, then the start of your last name.",
      "Nom de connexion": "Login",
      "Nom de connexion :": "Login:",
      "Se connecter": "Sign in",
      "Espace administrateur": "Administrator area",
      "Nom de connexion inconnu.": "Unknown login.",
      "Utilisateurs": "Users",
      "Utilisateur": "User",
      "Espace administrateur et noms de connexion.": "Administrator area and logins.",
      "Mot de passe": "Password",
      "Confirmer le mot de passe": "Confirm the password",
      "Enregistrer le mot de passe": "Save the password",
      "Prénom": "First name",
      "Nom": "Last name",
      "Ajouter l'utilisateur": "Add the user",
      "Dès qu'un utilisateur est actif, la connexion est demandée pour saisir. Sans serveur, ces comptes existent seulement dans ce navigateur.": "As soon as one user is active, signing in is required for entry. Without a server, these accounts exist only in this browser.",
      "Changer le mot de passe": "Change the password",
      "Quitter l'espace administrateur": "Leave the administrator area",
      "Entrez le mot de passe pour ouvrir les paramètres.": "Enter the password to open the settings.",
      "Actif": "Active",
      "Désactivé": "Disabled",
      "Désactiver": "Disable",
      "Réactiver": "Enable",
      "Nouveau nom de connexion :": "New login:",
      "Le nom de connexion doit avoir la forme prenom.nom.": "The login must look like firstname.lastname.",
      "Ce nom de connexion existe déjà.": "This login already exists.",
      "Utilisateur modifié.": "User updated.",
      "Utilisateur supprimé.": "User deleted.",
      "Utilisateur ajouté.": "User added.",
      "Mot de passe incorrect.": "Wrong password.",
      "Ce navigateur ne permet pas de protéger un mot de passe à cette adresse.": "This browser cannot protect a password at this address.",
      "Le mot de passe doit avoir au moins 8 caractères.": "The password must have at least 8 characters.",
      "Les deux mots de passe sont différents.": "The two passwords do not match.",
      "Saisissez un prénom et un nom.": "Enter a first and last name.",
      "Exporter (CSV)": "Export (CSV)",
      "Export CSV terminé.": "CSV export complete.",
      "Inventaire": "Inventory",
      "Remplacer": "Replace",
      "Importer": "Import",
      "Remplacer les {actuel} ligne(s) actuelles par les {nouveau} ligne(s) du fichier ?": "Replace the current {actuel} row(s) with the {nouveau} row(s) from the file?",
      "Importer les {nouveau} ligne(s) du fichier ?": "Import the {nouveau} row(s) from the file?",
      "Ce fichier vient d’un autre inventaire : {id}.": "This file comes from another inventory: {id}.",
      "{n} ligne(s) non valides seront ignorées.": "{n} invalid row(s) will be ignored.",
      "Import terminé : {n} ligne(s).": "Import complete: {n} row(s).",
      "Fichier non reconnu. Choisissez un export JSON de cette application.": "File not recognized. Choose a JSON export from this app.",
      "Aucun article valide dans ce fichier. La liste n’a pas été modifiée.": "No valid items in this file. The list was not changed.",
      "Personnalisation visuelle de l'application.": "Customize the application's appearance.",
      "Paramètres enregistrés avec succès sur cet appareil. Les options prises en charge sont appliquées dans l’inventaire à sa prochaine ouverture. La connexion SharePoint et certaines fonctions avancées restent à développer.": "Settings saved successfully on this device. Supported options apply the next time you open inventory. SharePoint and some advanced features are still pending.",
      "Paramètres enregistrés. Ils s’appliquent à la prochaine ouverture de l’inventaire.": "Settings saved. They apply the next time you open the inventory.",
      "L’identifiant de l’inventaire est obligatoire.": "Inventory ID is required.",
      "La quantité par défaut doit être un entier entre 1 et 999999.": "Default quantity must be an integer from 1 to 999999.",
      "Le site SharePoint doit utiliser HTTPS.": "The SharePoint site must use HTTPS.",
      "L’URL SharePoint n’est pas valide.": "The SharePoint URL is invalid.",
      "Impossible de lire les paramètres enregistrés.": "Unable to read saved settings.",
      "Échec de sauvegarde : stockage local indisponible.": "Save failed: local storage unavailable.",
      "Rétablir les valeurs par défaut ? Les modifications seront enregistrées uniquement après avoir cliqué sur Enregistrer.": "Restore defaults? Changes will only be saved after clicking Save settings.",
      "Valeurs par défaut chargées. Cliquez sur Enregistrer.": "Defaults loaded. Click Save settings.",
      "Inventaire de fin d'année": "Year-end inventory",
    }
  };
  // All French literals found in the static pages can be translated without changing layout.
  const originalText = new WeakMap();
  const originalAttributes = new WeakMap();
  let language = 'fr';
  const lookup = (key, lang = language) => translations[lang]?.[key] || translations[lang]?.[String(key).replaceAll('’', "'")] || key;
  function translateNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!originalText.has(node)) originalText.set(node, node.nodeValue);
      const source = originalText.get(node);
      const trimmed = source.trim();
      if (trimmed) node.nodeValue = source.replace(trimmed, lookup(trimmed));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (['SCRIPT','STYLE','TEXTAREA'].includes(node.tagName)) return;
    for (const attr of ['placeholder','title','aria-label']) {
      if (node.hasAttribute(attr)) {
        let original = originalAttributes.get(node);
        if (!original) { original = {}; originalAttributes.set(node, original); }
        if (!(attr in original)) original[attr] = node.getAttribute(attr);
        node.setAttribute(attr, lookup(original[attr]));
      }
    }
    for (const child of node.childNodes) translateNode(child);
  }
  function setLanguage(next, save = true) {
    language = next === 'en' ? 'en' : 'fr';
    document.documentElement.lang = language;
    translateNode(document.body);
    document.querySelectorAll('#languageSelect').forEach(select => {
      if (select.value !== language) select.value = language;
    });
    if (save) {
      try { localStorage.setItem('inventory_language', language); } catch {}
    }
    document.dispatchEvent(new CustomEvent('inventory:language', {detail:{language}}));
  }
  function getLanguage() { return language; }
  window.InventoryI18n = {t:lookup, setLanguage, getLanguage};
  function init() {
    let saved = 'fr';
    try { saved = localStorage.getItem('inventory_language') || window.CONFIG?.SERVER?.settings.defaultLanguage || JSON.parse(localStorage.getItem('inventory_settings_v1') || '{}').defaultLanguage || 'fr'; } catch {}
    setLanguage(saved, false);
    document.querySelectorAll('#languageSelect, [name="defaultLanguage"]').forEach(select => {
      select.addEventListener('change', () => setLanguage(select.value));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
