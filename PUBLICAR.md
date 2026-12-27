# Cómo publicar Dreaming of Shambhala

Las dos apps salen de la misma web (`apps/web`) y llevan todo adentro. La versión está en `apps/app/package.json`; el número de build sube solo en cada envío.

- Id de la app: `com.vajrakula.shambhala`. **No se puede cambiar después del primer envío.**
- Nombre en las tiendas: `Dreaming of Shambhala`. Nombre bajo el ícono: `Dreaming of Shambhala` en iPhone, porque Apple rechaza los que ya usa otra app, y `Shambhala` en Android.

## Antes de la primera vez

1. **Política de privacidad:** https://shambhala.vajrakula.com/apps/web/privacy.html. También está enlazada en la app, en Más, Acerca de.
2. **Clonar el repositorio en la Mac** en `~/Developer/shambhala`, fuera de iCloud.
3. **Crear la app en cada tienda.**
   - App Store Connect: Apps, botón +, con el id de arriba. Si no aparece en la lista, regístralo antes en developer.apple.com, en Identifiers.
   - Play Console: Crear app.
4. **Cargar las claves en este repositorio**, desde esa carpeta. GitHub las guarda por repositorio, así que hay que cargarlas otra vez aunque sean las de 108 Pujas.

   | Secret | Cómo |
   |---|---|
   | `APPLE_APP_STORE`, `APPLE_KEY_ID`, `APPLE_ISSUER_ID`, `APPLE_TEAM_ID` | `bash scripts/cargar-claves-apple.sh AuthKey_XXXX.p8` |
   | `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` | `bash scripts/crear-clave-android.sh`, una sola vez |
   | `GOOGLE_PLAY_STORE` | a mano, en Settings, Secrets and variables, Actions. La cuenta de servicio necesita permiso sobre esta app en Play Console |

### Sin la Mac, solo con el navegador

El workflow firma la app de iPhone en GitHub, pero Apple solo lo permite con una clave de rol **Admin**. Con una de App Manager falla al firmar.

1. En App Store Connect: Users and Access, Integrations, App Store Connect API, botón +, rol **Admin**. Descarga el `.p8`: se puede bajar una sola vez. En esa página están también el Key ID y el Issuer ID.
2. En GitHub, en este repositorio: Settings, Secrets and variables, Actions, New repository secret. Carga `APPLE_APP_STORE` (todo el texto del `.p8`), `APPLE_KEY_ID`, `APPLE_ISSUER_ID` y `APPLE_TEAM_ID`.
3. Crea la app en App Store Connect antes del primer envío.

Esa clave da acceso completo a la cuenta: guárdala en un lugar seguro y no la mandes por chat. La misma sirve para todas las apps.

## Enviar una versión

En GitHub: Actions, **Publicar apps**, Run workflow.

- **iPhone:** llega a TestFlight. Pruébala ahí y después envíala a revisión desde App Store Connect.
- **Si las Mac de GitHub se demoran:** en tu Mac, con Xcode, `APPLE_TEAM_ID=XXXXXXXXXX bash scripts/enviar-iphone.sh` compila, firma con la cuenta abierta en Xcode y sube a TestFlight. La Mac tiene que estar desbloqueada.
- **Android, la primera vez:** desmarca *Subir a Google Play*, descarga `android-aab` al pie de la ejecución y súbelo a mano en Prueba interna. Desde la segunda vez se sube solo.

## Cuando una app ya esté en la tienda

Los enlaces a las tiendas aparecen solo en la web, al crear el personaje y en Más. Se cargan en `STORES`, en `apps/web/js/windows.js`. Ya están los dos: Google Play y App Store (aprobada el 26/12/2026).

Las novedades de cada versión y el texto para Apple están en `store/NOVEDADES-<versión>.md`.

## Qué poner en las fichas

| Campo | Dónde está |
|---|---|
| Textos en los seis idiomas | `store/texts/` |
| Capturas de iPhone (6,9"), iPad (13") y Android | `store/screenshots/<idioma>/` |
| Ícono y banner de Google Play | `store/play-icon-512.png`, `store/play-banner-1024x500.png` |
| Respuestas de los formularios, campo por campo | `store/FICHAS.md` |

## Probar sin las tiendas

Cada cambio en las apps las compila (**Compilar**, en Actions). Al pie de la ejecución queda `shambhala-prueba-android`, un `.apk` que se instala directo en un teléfono Android.

En la Mac, con Node 24, Xcode y Android Studio:

    cd apps/app
    npm install
    npm run ios       # o: npm run android
