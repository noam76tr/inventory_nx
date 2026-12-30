# Installer, transférer, revenir en arrière

**Français** · [English](INSTALLATION.en.md)

Pour Windows, avec Chrome ou Edge. Règle simple : **ne supprimez jamais l'ancien dossier** et **ne videz pas les données du navigateur**.

## 1. Sauvegarder vos données

Dans l'application que vous utilisez aujourd'hui :

1. Ouvrez **⚙ → Sauvegarde et transfert → Faire une sauvegarde complète**. Un fichier est téléchargé.
2. Cette rubrique n'existe pas (V2.5 ou plus ancienne) ? Passez à l'étape 2, puis faites la sauvegarde **dès l'ouverture** de la nouvelle version : elle lit les mêmes données.
   En attendant, pour chaque inventaire, cliquez sur **Exporter (JSON)** et sur **Exporter (Excel)** dans la page de saisie.
3. Copiez ces fichiers sur une clé USB ou un dossier du réseau.
4. Avec le serveur : arrêtez-le (Ctrl + C dans sa fenêtre), puis copiez tout le dossier `server/data`.

## 2. Installer la nouvelle version, sans serveur

1. Fermez tous les onglets de l'application.
2. Renommez l'ancien dossier, par exemple `inventory_nx_ancien`. Gardez-le.
3. Faites un clic droit sur le fichier zip, puis **Extraire tout**.
4. Mettez le nouveau dossier `inventory_nx` **au même endroit et avec le même nom** que l'ancien.
5. Ouvrez `index.html` avec **le même navigateur** qu'avant.
6. Vérifiez : le numéro de version dans ⚙, le nombre d'articles, les utilisateurs et le catalogue.
7. Faites une sauvegarde dans **⚙ → Sauvegarde et transfert**, puis cliquez sur **Vérifier une sauvegarde**.

## 3. Installer la nouvelle version, avec le serveur

1. Arrêtez le serveur et copiez `server/data` (étape 1).
2. Extrayez le zip dans un nouveau dossier.
3. Copiez l'ancien dossier `server/data` dans le nouveau dossier `server`.
4. Double-cliquez sur `server/demarrer_serveur.bat`.
5. Ouvrez l'adresse affichée et vérifiez les listes et les utilisateurs.

La première installation du serveur est expliquée dans la [notice du serveur](server/README.md).

## 4. Transférer les données d'un PC vers le serveur

1. Sur le PC, ouvrez l'application **par double-clic sur `index.html`**, comme d'habitude.
2. **⚙ → Sauvegarde et transfert → Faire une sauvegarde complète**.
3. Ouvrez ensuite **l'adresse du serveur** (sur le PC du serveur : `http://localhost:3000`) et connectez-vous comme administrateur.
4. **⚙ → Sauvegarde et transfert → Choisir une sauvegarde de PC**, puis choisissez le fichier.
5. Lisez les différences affichées, puis acceptez. L'application compare ensuite les nombres avant et après.
6. Recommencez pour chaque PC. Un même article n'est jamais compté deux fois si vous importez le même fichier deux fois.
7. Donnez un code provisoire à chaque utilisateur : **⚙ → Utilisateurs**.

Les données restent aussi dans le navigateur du PC : rien n'est effacé.

## 5. Revenir à la version précédente

**Sans serveur**
1. Fermez les onglets, renommez le nouveau dossier, puis redonnez à l'ancien son nom d'origine.
2. Ouvrez `index.html` : l'ancienne version relit les mêmes données, y compris les saisies faites entre-temps.

**Avec le serveur**
1. Arrêtez le serveur.
2. Pour garder les saisies faites entre-temps, copiez le dossier `server/data` de la nouvelle version dans l'ancienne. Pour retrouver l'état d'avant, laissez l'ancien dossier `server/data`.
3. Démarrez le serveur depuis l'ancien dossier.

La version 2.5 et les plus anciennes ne connaissent pas les mots de passe des utilisateurs. La version 2.6 ne connaît pas les articles inactifs ni les sources du catalogue : elle garde la dernière liste, mais une modification du catalogue y rend les articles inactifs de nouveau actifs.

**Données perdues ou abîmées**
- Sans serveur : **⚙ → Sauvegarde et transfert → Vérifier une sauvegarde**, choisissez le fichier de l'étape 1, puis **Restaurer cette sauvegarde**.
- Avec le serveur : arrêtez-le, renommez `server/data/inventory.json`, copiez à sa place un fichier de `server/data/sauvegardes` sous le nom `inventory.json`, puis redémarrez.
