# Nouveautés

## Version 2.6 (30 décembre 2026)

**Avec le serveur**
- Un mot de passe par utilisateur, enregistré haché. L'administrateur donne un code provisoire, à changer à la première connexion. Il peut le réinitialiser, jamais le voir.
- Une seule session par compte : « Vous êtes déjà connecté ailleurs », avec « Continuer ici » ou « Annuler ». Plusieurs onglets du même navigateur comptent pour une seule session.
- Après une session fermée ailleurs ou par inactivité, le nom de connexion est déjà rempli ; le mot de passe est toujours demandé.
- Déconnexion automatique après inactivité, réglable (30 minutes par défaut), avec un avertissement 1 minute avant.
- Nouvelle rubrique « Connexions » : liste des personnes connectées, avec un bouton pour les déconnecter.
- Un message clair quand une session est fermée. Les saisies pas encore envoyées sont gardées et envoyées à la prochaine connexion de la même personne.
- Sauvegarde automatique chaque jour, les 30 dernières sont gardées.
- Démarrage sous Windows par double-clic, et outil pour un mot de passe administrateur oublié.

**Avec ou sans serveur**
- Nouvelle rubrique « Sauvegarde et transfert » : sauvegarde complète d'un PC, contrôle, restauration, et import sur le serveur avec les différences montrées avant.
- Tous les popups ont le même style ; ceux du navigateur ont été remplacés.

**Reste à vérifier**
- Essai manuel n° 13 : une session sans signe de vie depuis 2 minutes n'est plus considérée comme active. Vérifié par les tests automatiques, pas encore à la main dans Chrome et Edge.

**À savoir**
- Sans serveur : pas de mot de passe utilisateur, ni de gestion des sessions.
- Avant un vrai usage du serveur, une adresse HTTPS est nécessaire (voir `server/README.md`).
