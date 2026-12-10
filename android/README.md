# Application Android ScolarIA (TWA)

Coque Android qui ouvre https://scolaria-rw.vercel.app en plein écran (Trusted Web Activity).
Le contenu vient du site : une mise à jour du site met l'appli à jour sans republier l'APK.

Construire (JDK 17+, Gradle 8.13+, Android SDK platform 36) :

    echo "sdk.dir=/chemin/vers/android-sdk" > local.properties
    KS_FILE=/chemin/scolaria.keystore KS_PASS=... gradle :app:assembleRelease
    cp app/build/outputs/apk/release/app-release.apk ../public/download/ScolarIA.apk

La clé de signature n'est PAS dans le dépôt. Elle est conservée dans les variables d'environnement
Vercel `ANDROID_KEYSTORE_B64` et `ANDROID_KEYSTORE_PASS` (sensibles). Toujours signer avec la même clé :
sinon Android refuse la mise à jour, et l'empreinte de `public/.well-known/assetlinks.json` ne correspond plus
(la barre d'adresse réapparaît dans l'appli). Incrémenter `versionCode` à chaque nouvel APK.
