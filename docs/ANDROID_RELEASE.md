# Empaquetado y Release Android — Twins Fire

Checklist para empaquetar **Twins Fire** como app nativa Android (TWA / Capacitor WebView) siguiendo `android-packaging-release`:

## 1. Permisos mínimos (`AndroidManifest.xml`)
- Solo `android.permission.INTERNET` (sincronización opcional y búsqueda Open Food Facts) y `android.permission.VIBRATE` (háptica suave al completar series).
- `android.permission.RECORD_AUDIO` **solo** si se activa la entrevista por voz; solicitar en runtime con justificación y fallback por texto.
- Prohibido pedir ubicación, contactos o almacenamiento externo amplio.

## 2. Edge-to-edge, cutouts e IME (teclado)
- En `MainActivity`: habilitar `enableEdgeToEdge()`.
- En el WebView: `viewport-fit=cover`, `interactive-widget=resizes-content` y `100dvh` (nunca `100vh` rígido).
- CSS ya respeta `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)`.

## 3. Firmas separadas (`debug` vs `release`)
- `debug`: keystore autogenerada solo local (no publicar).
- `release`: generar keystore dedicada (`keytool -genkey -v -keystore twinsfire-release.jks -alias twinsfire -keyalg RSA -keysize 4096 -validity 10000`).
- Guardar contraseñas fuera del repositorio (variables de entorno / secrets de CI).

## 4. R8 / ProGuard (`proguard-rules.pro`)
```proguard
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn com.google.android.material.**
```
Probar siempre el build `minifyEnabled true` en dispositivo físico verificando persistencia IndexedDB, cronómetro en segundo plano (`visibilitychange`) y exportación JSON/CSV.
