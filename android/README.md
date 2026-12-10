# Application Android ScolarIA

Application Android (WebView) qui affiche https://scolaria-rw.vercel.app directement, sans passer par Chrome :
écran de démarrage avec le logo, import de PDF, lecture audio, empreinte (WebAuthn si le WebView du téléphone le permet),
page « Pas de connexion » hors ligne, liens tel:/Mobile Money ouverts dans l'appli concernée.
Le contenu vient du site : une mise à jour du site met l'appli à jour sans republier l'APK.

Construire (JDK 17+, Gradle 8.13+, Android SDK platform 36) :

    echo "sdk.dir=/chemin/vers/android-sdk" > local.properties
    KS_FILE=/chemin/scolaria.keystore KS_PASS=... gradle :app:assembleRelease
    cp app/build/outputs/apk/release/app-release.apk ../public/download/ScolarIA.apk

La clé de signature n'est PAS dans le dépôt. Elle est conservée dans les variables d'environnement
Vercel `ANDROID_KEYSTORE_B64` (clé encodée en base64) et `ANDROID_KEYSTORE_PASS` (type « encrypted » :
privées, mais relisibles par le propriétaire du compte ; ne pas les passer en « sensitive », qui les rendrait illisibles).
Récupérer la clé : Vercel → projet → Settings → Environment Variables, ou `vercel env pull`, puis
`base64 -d` de ANDROID_KEYSTORE_B64 vers scolaria.keystore. Toujours signer avec la même clé :
sinon Android refuse la mise à jour, et l'empreinte de `public/.well-known/assetlinks.json` ne correspond plus
(l'empreinte ne marche plus dans l'appli). Incrémenter `versionCode` à chaque nouvel APK.
