# AluMg Devis (application locale Android et iOS)

Application Android **hors ligne** : devis, vue 3D, PDF personnalisé et partagé, gain par ouvrage et total, besoin en profilés, bon de commande et plan de coupe, prix au m² ou au mètre linéaire par type d'ouvrage, français et anglais, thème clair et sombre.

Compte : le menuisier se connecte **une fois** à son compte AluMg dans l'app (`lib/account.ts`, routes `/api/app/login` et `/api/app/me`) ; ensuite tout marche hors ligne. Pas de compte : le bouton ouvre l'inscription sur le site. Le jeton est une session du compte : réinitialiser le mot de passe ou suspendre le compte le révoque à la prochaine connexion au réseau.

Formule : **10 devis créés par mois** en gratuit (`APP_FREE_QUOTES`, `lib/app-account.ts`), compteur tenu dans le téléphone ; un abonnement payé (`/abonnement`, `users.paid_until`) lève la limite. Contact : message à l'équipe (lu dans `/admin/messages-site`), Messenger, WhatsApp.

- Export statique de Next.js (`output: "export"`), qui réutilise `lib/` et `components/` du site (racine Turbopack = dépôt).
- Une seule page, navigation par l'ancre (`lib/route.ts`) : le serveur local de Capacitor ne sert que des fichiers.
- Données dans le téléphone (`localStorage`, `lib/store.ts`) : désinstaller l'application efface les devis.
- PDF : écrit dans le cache puis envoyé par la feuille de partage d'Android (`lib/share.ts`).
- Identifiant `mg.alumg.devis`, distinct de la coque en ligne `mg.alumg.app` (dossier `mobile/`). Même clé de signature, lue dans `mobile/keystore.properties`.

## Construire

    cd appli && npm install && ./build-apk.sh

Copie l'APK et son empreinte dans `public/downloads/` (page `/telecharger` du site). Développement dans un navigateur : `./node_modules/.bin/next dev appli` depuis la racine.
À chaque version diffusée, augmenter `versionCode` et `versionName` dans `android/app/build.gradle`.

## Version iOS

Projet Xcode dans `ios/` (Capacitor 6, paquets Swift : ni CocoaPods ni `pod install`). Même identifiant `mg.alumg.devis`, iOS 16.4 minimum (Tailwind v4 demande Safari 16.4), version alignée sur Android (`MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` dans `ios/App/App.xcodeproj/project.pbxproj`).

    (cd .. && ./node_modules/.bin/next build appli) && npm run ios && npx cap open ios

Prérequis : un Mac avec Xcode complet (pas seulement les outils en ligne de commande) et un compte Apple Developer pour signer (équipe à choisir dans Xcode, onglet *Signing & Capabilities*), puis *Product > Archive* pour TestFlight ou l'App Store.

Différences avec Android : pas de pont natif `AluMgPrint` ni `AluMgShare`. Le bouton Imprimer est masqué (la feuille de partage du PDF propose « Imprimer ») et l'envoi WhatsApp passe par la feuille de partage.

Icônes et écran de lancement (Android et iOS) : `node scripts/make-app-icons.mjs` depuis la racine.
