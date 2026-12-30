# Empaquetado y Release Android — Twins Fire v2

## Opción 1 (sin instalar nada localmente): GitHub Actions + Capacitor
1. Ve a **GitHub → Actions → Build Android APK (Twins Fire) → Run workflow** (o publica un tag `v2.0.0`).
2. El workflow [`.github/workflows/build-android.yml`](../.github/workflows/build-android.yml):
   - Ejecuta `node scripts/prepare-www.mjs` (copia solo `index.html`, `js/`, `data/`, `styles/`, `assets/`, `manifest.json`, `sw.js`).
   - Añade `@capacitor/android`, `@capacitor/haptics` y `@capacitor/splash-screen`.
   - Inyecta solo permisos mínimos (`INTERNET`, `VIBRATE`, `RECORD_AUDIO` en runtime para voz — sin ubicación, contactos ni almacenamiento externo amplio).
   - Compila `./gradlew assembleDebug` y publica `twinsfire-debug-apk` como artifact descargable.

## Opción 2 (rápida TWA): PWABuilder
1. Abre https://www.pwabuilder.com y pega `https://twins-fire.vercel.app`.
2. Descarga el paquete Android (APK/AAB firmado) para instalar directo en el teléfono.

## Opción 3 (compilación local con Node 22 + Android Studio)
```bash
node scripts/prepare-www.mjs
npm i --no-save @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6 @capacitor/haptics@6 @capacitor/splash-screen@6
npx cap add android && npx cap sync android
keytool -genkey -v -keystore twinsfire-release.jks -alias twinsfire -keyalg RSA -keysize 4096 -validity 10000
cd android && ./gradlew assembleRelease
```

## ProGuard / R8 (`proguard-rules.pro`)
```proguard
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn com.google.android.material.**
```
