# Dahira Massalikoul Jinane

Site public et première version de la plateforme de gestion. Le serveur Express sert les pages statiques et l’API sur la même origine ; MySQL conserve les comptes, membres, demandes d’adhésion, commissions, événements, messages, cotisations, paiements et sessions.

## Prérequis

- Node.js 20 ou plus récent et npm.
- MySQL 8.0 ou plus récent, démarré localement.

## Démarrage local sous Windows

1. Créez une base et un utilisateur MySQL dédié (ne réutilisez pas `root` en production). Exemple dans MySQL :

   ```sql
   CREATE DATABASE dahira_massalikoul_jinane CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

   Donnez à l’utilisateur de l’application les droits nécessaires sur cette base. Ne rendez pas MySQL accessible publiquement.

2. Créez le fichier local `.env` à partir de `.env.example`, puis renseignez `DB_NAME`, `DB_USER`, `DB_PASSWORD` et une clé `SESSION_SECRET` aléatoire d’au moins 32 caractères. Le serveur refuse les identifiants DB manquants et interdit `root` en production. Pour générer une clé :

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   Gardez `.env` secret : il est exclu de Git. `APP_ORIGIN` doit correspondre exactement à l’adresse utilisée dans le navigateur, par exemple `http://localhost:3000`.

3. Installez et préparez l’application :

   ```powershell
   npm.cmd install
   npm.cmd run db:migrate
   npm.cmd run superadmin:create -- administrateur@example.com
   npm.cmd start
   ```

   La commande crée le premier superadmin avec sa fiche membre et demande ses nom, prénom, téléphone et mot de passe (qui n’est pas affiché). Ouvrez ensuite `http://localhost:3000`.

Pour le développement avec redémarrage automatique : `npm.cmd run dev`.

## Fonctionnalités disponibles

- **Agenda** : création, modification et suppression des événements dans l’administration. Seuls les événements publiés apparaissent dans l’agenda public et sur l’accueil.
- **Accueil des rencontres** : pour une rencontre publiée à venir, l’administrateur lance le tirage, vérifie le membre proposé puis valide l’annonce. Il peut aussi choisir directement un membre parmi ceux qui n’ont pas encore accueilli pendant le cycle. La validation publie le nom complet sur l’agenda et enregistre une notification pour chaque fiche membre. Les membres disposant d’un compte actif la consultent dans leur espace. Les notifications ne sont pas envoyées par e-mail ou WhatsApp.
- **Actualités** : rédaction, modification, publication ou suppression d’articles depuis l’administration ; la page publique permet la recherche, le tri, le filtrage par catégorie et les vues grille/liste.
- **Langues** : interface disponible en français, anglais et wolof sur le site public, la connexion, l’espace membre et l’administration. Le choix est conservé dans le navigateur. Les traductions des actualités, événements et commissions se saisissent dans l’administration ; une traduction laissée vide affiche le texte français. Les traductions wolof de l’interface sont à faire relire par un locuteur de référence.
- **Adhésion** : formulaire public relié à MySQL, limitation anti-spam et suivi des demandes par les administrateurs (à examiner, en cours, acceptée ou refusée). Après acceptation, l’administration crée la fiche membre et transmet l’invitation séparément.
- **Galerie** : page publique prête à recevoir des albums. Aucune photo n’est publiée avant qu’elle soit fournie et validée.
- **Contact** : formulaire validé côté serveur, limitation des envois et stockage des messages ; les administrateurs peuvent les consulter, marquer comme lus ou archiver.
- **Membres** : création de fiches par l’administration, affectation à une commission, activation/désactivation et invitation à créer un mot de passe. Le lien d’invitation est à transmettre par un canal privé ; il expire après 48 heures.
- **Rôles d’administration** : jusqu’à 20 administrateurs au total, superadmins inclus, et 3 superadmins maximum. Tout administrateur est aussi membre. Les admins ont les mêmes droits de gestion, mais seul un superadmin peut nommer/rétrograder les administrateurs, gérer les superadmins ou associer une fiche membre aux anciens comptes admin.
- **Profils des membres** : chaque membre connecté peut ajouter ou supprimer sa photo de profil et sa couverture (JPEG, PNG ou WebP, 1 Mo par image). Le profil et l’annuaire visuel ne sont accessibles qu’aux membres connectés.
- **Commissions** : ajout, modification et suppression par l’administration ; les informations publiques sont affichées dans la page Activités.
- **Cotisations et paiements** : cotisations mensuelles en XOF et enregistrement manuel des paiements, y compris partiels. Un paiement supérieur au solde restant est refusé. Les paiements ne peuvent pas être modifiés ou effacés depuis l’interface afin de préserver le suivi.
- **Espaces** : navigation publique avec accès direct au contact, espace membre pour consulter son profil, sa commission, ses cotisations et les événements, espace d’administration réservé aux administrateurs. Les comptes admin associés à une fiche membre peuvent utiliser les deux espaces.
- **Actions rapides** : panneau de recherche et de raccourcis vers les modules publics, membres et administrateurs, accessible depuis toutes les pages.
- **Agenda** : recherche par titre ou lieu et filtres pour les événements à venir et les archives.
- **Navigation** : accès direct aux pages Identité, Activités, Actualités, Événements, Galerie, Contact, Adhésion et Connexion.
- **Permissions** : API protégée par rôle, sessions en base MySQL, cookies HttpOnly/SameSite, contrôle d’origine des requêtes, limitation des tentatives de connexion, requêtes SQL paramétrées et en-têtes Helmet.

## Architecture

- Pages HTML dans `pages/`, scripts navigateur dans `js/`, styles dans `css/` et visuels dans `images/`.
- API Node.js / Express dans `server/`.
- Schéma et migrations SQL dans `database/migrations/`.
- Scripts de base de données et de création du premier superadmin dans `scripts/`.
- Tests automatisés dans `tests/`.

`npm run db:migrate` applique une seule fois les fichiers de migration numérotés, y compris les tables des actualités et des demandes d’adhésion, les colonnes de traduction, le tirage d’accueil et les notifications, le stockage des images de profil et de couverture, et la hiérarchie des administrateurs (migrations `004_multilingual_content.sql` à `008_administrator_roles.sql`). La configuration MySQL et les secrets sont lus depuis `.env`. Exécutez la migration avant de redémarrer le site mis à jour.

## Déploiement

Le déploiement statique seul sur Netlify ne suffit plus : il n’exécute pas ce serveur Express ni ne fournit cette base MySQL. Déployez Node.js derrière HTTPS avec une base MySQL privée, configurez les variables d’environnement de production et utilisez un proxy de confiance uniquement si l’hébergeur en fournit un (`TRUST_PROXY=true`). Le fichier `_headers` reste utile pour un hébergement statique, tandis que le serveur Node applique ses propres en-têtes Helmet.

Avant la mise en production, configurez les sauvegardes et tests de restauration, la politique de conservation/suppression des messages et données de membres, les comptes MySQL à privilèges minimaux, la distribution réelle des invitations et la surveillance des erreurs. Les paiements en ligne, les notifications externes par e-mail ou WhatsApp, la réinitialisation de mot de passe et les permissions plus fines que les rôles superadmin/admin/membre ne sont pas inclus dans cette version.

## Vérification

```powershell
npm.cmd test
```
