# SYCAMORE — Fitness & Fuel

PWA personal offline-first con estética **Zen Glass** e identidad inspirada en *Twin Peaks* (`Sycamore Grove`). Funciona al instante en **PC (Windows)** y **Android**, pesa pocos KB y no requiere Node, Docker ni Android Studio.

## Qué incluye
- **Generador de rutina factible:** adapta split, ejercicios, series y descansos a tu disponibilidad real día por día (`Lun`–`Dom`), energía, equipo (**máquina, barra, mancuerna, calistenia, cardio**) y articulaciones sensibles.
- **Registro rápido (`Series × Reps × Peso`):** sobrecarga progresiva, cálculo automático de 1RM (Epley), temporizador de descanso flotante (con sonido y vibración en Android) y **897 ejercicios reales offline** (`yuhonas/free-exercise-db`, dominio público).
- **Nutrición por Regla de los Tercios:** plato circular interactivo (`¼`, `⅓`, `½`, `⅔`), método de cocción/aceite, base offline calibrada con **USDA FoodData Central** (incluyendo arepa, caraotas, plátano, yuca, casabe y básicos de gym) y búsqueda en vivo en **Open Food Facts**.
- **Metas científicas:** Mifflin-St Jeor + ajuste por días activos + recomendaciones para ganar masa, perder grasa, recomposición o resistencia.
- **Sincronización PC ↔ Android + Ligas con amigos (opcional, gratis):** adaptador real para **Supabase** (Auth + Postgres + RLS + códigos de invitación tipo `TP-7A4F2` + leaderboard justo por volumen relativo, sesiones, cardio y racha).

## Desplegar en Vercel (gratis, HTTPS para Android)
1. Sube esta carpeta (`sycamore`) a un repositorio de GitHub (o usa Vercel CLI: `vercel --prod`).
2. En **vercel.com**, importa el repositorio (sin comando de build: Framework Preset = **Other**, Output Directory = `.`).
3. Abre la URL `https://...vercel.app` en **Android (Chrome/Edge)** → menú **⋮ → Instalar aplicación / Agregar a pantalla de inicio**.
4. En PC (Chrome/Edge): icono de **Instalar Sycamore** en la barra de direcciones.

## Activar cuentas, sync y ligas (Supabase, gratis)
1. Crea un proyecto gratis en **supabase.com**.
2. Ve a **SQL Editor**, pega [`supabase/schema.sql`](./supabase/schema.sql) y pulsa **Run**.
3. En **Settings → API**, copia **Project URL** y **anon public key**.
4. Dentro de Sycamore → **Ajustes → Supabase Cloud**, pega ambos datos, pulsa **Guardar conexión** y luego crea tu cuenta en **Ligas**.
5. Crea una liga y comparte el código `TP-XXXXX` con tus amigos.

## Datos open-source y licencias
- `data/exercises-db.json`: derivado de [`yuhonas/free-exercise-db`](https://github.com/yuhonas/free-exercise-db) (dominio público / Unlicense).
- `data/foods.js`: valores aproximados de referencia basados en **USDA FoodData Central**.
- Búsqueda online de productos: API pública de **Open Food Facts**.
