# AluMg Devis (application Android locale)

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
