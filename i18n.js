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
      "Campagne active et gestion des périodes de comptage.": "Active campaign and counting periods.",
      "Inventaires multiples": "Multiple inventories",
      "Prévoir plusieurs campagnes distinctes.": "Allow separate counting campaigns.",
      "+ Nouvel inventaire": "+ New inventory",
      "Avec le statut Fermé ou Archivé, la liste reste visible et exportable, mais ne peut plus être modifiée. Remettez Ouvert pour reprendre la saisie.": "With the Closed or Archived status, the list can still be viewed and exported, but no longer changed. Set it back to Open to resume entry.",
      "Saisie libre aujourd'hui, catalogue officiel plus tard.": "Free entry now, official catalog later.",
      "Autoriser la saisie libre": "Allow free entry",
      "Accepter tout numéro d'article non vide.": "Accept any nonempty item number.",
      "Catalogue obligatoire": "Catalog required",
      "Réserver les saisies aux références officielles.": "Restrict entries to official item numbers.",
      "Validation automatique": "Automatic validation",
      "Contrôler les références dans CatalogueArticles.": "Check references against CatalogueArticles.",
      "Les contrôles catalogue nécessitent la connexion SharePoint et ne sont pas actifs dans cette version.": "Catalog checks require SharePoint and are not active in this version.",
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
      "Excel et CSV affichent ou masquent leur bouton dans l'application. Le fichier Excel contient un onglet par inventaire enregistré dans ce navigateur.": "Excel and CSV show or hide their button in the app. The Excel file has one tab per inventory saved in this browser.",
      "Importer (JSON)": "Import (JSON)",
      "Exporter (JSON)": "Export (JSON)",
      "Exporter (Excel)": "Export (Excel)",
      "Exporter (CSV)": "Export (CSV)",
      "Export Excel terminé : {n} inventaire(s).": "Excel export complete: {n} inventory(ies).",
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
      "Les couleurs s'appliquent à la prochaine ouverture de l'inventaire.": "Colors apply the next time you open the inventory.",
      "Paramètres enregistrés avec succès sur cet appareil. Les options prises en charge sont appliquées dans l’inventaire à sa prochaine ouverture. La connexion SharePoint et certaines fonctions avancées restent à développer.": "Settings saved successfully on this device. Supported options apply the next time you open inventory. SharePoint and some advanced features are still pending.",
      "Paramètres enregistrés. Ils s’appliquent à la prochaine ouverture de l’inventaire.": "Settings saved. They apply the next time you open the inventory.",
      "L’identifiant de l’inventaire est obligatoire.": "Inventory ID is required.",
      "La quantité par défaut doit être un entier entre 1 et 999999.": "Default quantity must be an integer from 1 to 999999.",
      "Choisissez soit la saisie libre, soit le catalogue obligatoire.": "Choose either free entry or required catalog.",
      "Le site SharePoint doit utiliser HTTPS.": "The SharePoint site must use HTTPS.",
      "L’URL SharePoint n’est pas valide.": "The SharePoint URL is invalid.",
      "Impossible de lire les paramètres enregistrés.": "Unable to read saved settings.",
      "Échec de sauvegarde : stockage local indisponible.": "Save failed: local storage unavailable.",
      "Rétablir les valeurs par défaut ? Les modifications seront enregistrées uniquement après avoir cliqué sur Enregistrer.": "Restore defaults? Changes will only be saved after clicking Save settings.",
      "Valeurs par défaut chargées. Cliquez sur Enregistrer.": "Defaults loaded. Click Save settings.",
      "Inventaire de fin d'année": "Year-end inventory",
      "Ex. Comptage de l'entrepôt principal": "e.g. Main warehouse count"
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
    try { saved = localStorage.getItem('inventory_language') || JSON.parse(localStorage.getItem('inventory_settings_v1') || '{}').defaultLanguage || 'fr'; } catch {}
    setLanguage(saved, false);
    document.querySelectorAll('#languageSelect, [name="defaultLanguage"]').forEach(select => {
      select.addEventListener('change', () => setLanguage(select.value));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
