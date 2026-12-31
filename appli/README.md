# AluMg Devis (application locale Android et iOS)

Application Android : devis **hors ligne**, vue 3D, PDF personnalisé et partagé, gain par ouvrage et total, besoin en profilés, bon de commande et plan de coupe, prix au m² ou au mètre linéaire par type d'ouvrage, français et anglais, thème clair et sombre.

Accès : connexion au compte AluMg (menuisier ; un client y retrouve son espace : demandes, devis reçus, messages) demandée **une seule fois**, au premier lancement (il faut internet ; jeton valable 365 jours, gardé dans le téléphone). Ensuite l'application marche **sans connexion**, gratuite et sans limite, tant que l'interrupteur « Licence de l'application AluMg Devis » du tableau de bord `/admin` est éteint (table `site_config`, clé `app_licence`).
Allumé : dès que le téléphone a du réseau (ouverture, retour des données mobiles), l'app interroge `POST /api/app/licence` ; l'essai d'**un mois** (30 jours) de ce téléphone commence (date tenue par le serveur, `lib/app-trial.ts`), l'app prévient une fois puis affiche les jours restants. Essai fini : les devis existants restent consultables et partageables, la création demande l'abonnement payé sur le site (`/abonnement`, `users.paid_until`), rattaché en se connectant au compte dans Réglages (`lib/account.ts`, routes `/api/app/login` et `/api/app/me`). Logique côté app : `lib/licence.ts`. Contact : message à l'équipe (compte connecté, lu dans `/admin/messages-site`), Messenger, WhatsApp.

## Fil, messagerie et notifications (internet requis)

L'accueil est le fil d'actualité, comme un réseau social (onglets Fil, Mes devis, Créer, Messages, Profil ; configuration et fournisseurs dans le menu du haut).

- Fil : `components/FeedScreen.tsx`, `lib/feed.ts`. Demandes des clients et publications de l'équipe, filtre « Demandes de devis », réactions, commentaires. La dernière page lue reste affichée hors ligne. « Répondre par un devis » crée le devis dans le téléphone (hors ligne) ; à la synchronisation, le site le rattache à la demande et l'envoie au client (`lib/app-sync.ts` du site).
- Messagerie : `components/MessagesScreen.tsx`, `lib/chat.ts`. Conversations, texte et photos, même fond que le site. Non-lus relevés toutes les 30 s (4 s dans une discussion ouverte), badge sur l'onglet, notification Android (`@capacitor/local-notifications`) pour un nouveau message ; la toucher ouvre la discussion.
- Appels au site : `lib/remote.ts`, jeton du compte (`Authorization: Bearer`), routes ouvertes par `requireViewer` (site, `lib/app-account.ts`) aux seuls menuisiers vérifiés.
- Limite (shortcut) : sans Firebase, aucune notification quand l'application est fermée.
- Développement dans un navigateur : `NEXT_PUBLIC_ALUMG_WEB= ALUMG_DEV_API=http://localhost:3000 ./node_modules/.bin/next dev appli` (l'API locale passe par `/api`). Les envois (POST) y sont refusés par le contrôle d'origine du site : les tester depuis le téléphone ou par `curl` avec le jeton.

- Export statique de Next.js (`output: "export"`), qui réutilise `lib/` et `components/` du site (racine Turbopack = dépôt).
- Une seule page, navigation par l'ancre (`lib/route.ts`) : le serveur local de Capacitor ne sert que des fichiers.
- Données dans le téléphone (`localStorage`, `lib/store.ts`) : désinstaller l'application efface les devis.
- PDF : écrit dans le cache puis envoyé par la feuille de partage d'Android (`lib/share.ts`).
- Identifiant `mg.alumg.devis`, distinct de la coque en ligne `mg.alumg.app` (dossier `mobile/`). Même clé de signature, lue dans `mobile/keystore.properties`.

## Construire

    cd appli && npm install && ./build-apk.sh

Copie l'APK et son empreinte dans `public/downloads/` (page `/telecharger` du site). Développement dans un navigateur : `./node_modules/.bin/next dev appli` depuis la racine.
À chaque version diffusée, augmenter `versionCode` et `versionName` dans `android/app/build.gradle`.

## Mise à jour automatique (sans nouvel APK)

    cd appli && ./publish-update.sh

Zippe l'export dans `public/downloads/appli/` et écrit `latest.json` ; une fois le site déployé, chaque téléphone connecté télécharge le contenu en arrière-plan (`lib/update.ts`, plugin `@capgo/capacitor-updater` en mode manuel, sans service Capgo) et l'active au prochain lancement. Somme SHA-256 vérifiée ; un contenu qui ne démarre pas est annulé. Un changement natif (MainActivity, plugin) demande encore un APK : relever alors `MIN_NATIVE` dans le script. Les APK antérieurs à la 1.12 n'ont pas le plugin : une dernière installation manuelle est nécessaire.

## Version iOS

Projet Xcode dans `ios/` (Capacitor 6, paquets Swift : ni CocoaPods ni `pod install`). Même identifiant `mg.alumg.devis`, iOS 16.4 minimum (Tailwind v4 demande Safari 16.4), version alignée sur Android (`MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` dans `ios/App/App.xcodeproj/project.pbxproj`).

    (cd .. && ./node_modules/.bin/next build appli) && npm run ios && npx cap open ios

Prérequis : un Mac avec Xcode complet (pas seulement les outils en ligne de commande) et un compte Apple Developer pour signer (équipe à choisir dans Xcode, onglet *Signing & Capabilities*), puis *Product > Archive* pour TestFlight ou l'App Store.

Différences avec Android : pas de pont natif `AluMgPrint` ni `AluMgShare`. Le bouton Imprimer est masqué (la feuille de partage du PDF propose « Imprimer ») et l'envoi WhatsApp passe par la feuille de partage.

Icônes et écran de lancement (Android et iOS) : `node scripts/make-app-icons.mjs` depuis la racine.
