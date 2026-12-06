# Flowix renovado: cómo volver a ponerlo en marcha

La versión nueva usa Next.js y Supabase. El código anterior, que en este repositorio usa Firebase, queda como referencia en la raíz. **No apuntes el sitio actual a la versión nueva hasta probarla.** Este cambio no migra datos, usuarios, archivos ni URLs automáticamente. Si ya usabas una base Supabase fuera del repositorio, confirmá el proyecto y su esquema antes de mover datos.

## 1. Confirmar o preparar el proyecto

- Si el proyecto de Flowix aparece pausado, comprobá primero el **nombre, organización y referencia**. Después usá **Resume project** en el panel de Supabase. No reactives un proyecto distinto.
- Si preferís empezar de cero, usá un proyecto de prueba separado. Confirmá la organización y el costo antes de crearlo.
- Si hay comercios, productos, clientes o pedidos que conservar, guardá el respaldo de datos y archivos antes de cambiar nada. No borres tablas ni reimportes un backup sobre producción solo para instalar este esquema.

## 2. Crear las tablas

En **SQL Editor → New query**, pegá el contenido completo de [20261206000000_flowix.sql](../supabase/migrations/20261206000000_flowix.sql). Ejecutalo una sola vez en el proyecto confirmado. Si ya usás migraciones con Supabase CLI, aplicá ese archivo con tu flujo de migraciones **en lugar** del SQL Editor para no registrarlo dos veces.

El SQL crea todas las tablas y funciones de la versión nueva, de manera aditiva y en una sola transacción. No borra tablas preexistentes ni toca los datos de la app anterior. Si ya existe alguna tabla `fx_*`, detenete y revisá qué migración ya se aplicó; no la borres para forzar la instalación.

| Tabla | Contenido |
| --- | --- |
| `fx_stores` | Comercio, propietario (Supabase Auth), slug, descripción, contacto, publicación, apertura, modalidades y cargo de envío. |
| `fx_categories` | Secciones de la carta, orden y visibilidad. |
| `fx_products` | Productos, categoría, descripción, imagen HTTPS, precio, visibilidad y grupos de opciones. |
| `fx_orders` | Pedido, número por comercio, contacto, modalidad y dirección/mesa, importes, estado y fecha. |
| `fx_order_items` | Renglones con nombre, precio, cantidad y extras congelados al confirmar. |
| `fx_order_requests` | Control interno de reintentos, para que una confirmación repetida no duplique el pedido. |

La cuenta vive en `auth.users`. No hay que crear ni copiar contraseñas en una tabla pública. Los dueños solo acceden a sus comercios, productos y pedidos. La carta pública expone únicamente los campos del catálogo publicado. Los datos de contacto y los pedidos no se exponen por tablas anónimas. Los importes son **pesos argentinos enteros**, no centavos.

Las funciones públicas son `fx_get_menu` (carta), `fx_place_order` (confirmación validada, con subtotal/extras/envío recalculados y rechazo si cambió el total mostrado) y `fx_update_order` (solo dueño; valida cambios de estado).

## 3. Configurar Authentication

1. Habilitá el acceso por **Email** con contraseña. Mantené activa la confirmación de correo, desactivá los inicios anónimos y configurá una longitud mínima de 10 caracteres.
2. En **Authentication → URL Configuration**, poné como **Site URL** la URL HTTPS de la app, sin ruta. En **Redirect URLs**, agregá `https://TU-DOMINIO/auth/confirm`. Para desarrollo, si lo necesitás, agregá también `http://localhost:3000/auth/confirm`. Evitá comodines para producción.
3. En **Authentication → Email Templates**, configurá las plantillas **Confirm signup** y **Reset password** con estos enlaces. Si tu editor conserva HTML, copiá las líneas tal como aparecen. No reemplaces `TokenHash` con la contraseña ni con una clave de API:

   **Confirm signup**
   ```html
   <p>Para activar tu cuenta de Flowix:</p>
   <p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email">Confirmar correo</a></p>
   ```

   **Reset password**
   ```html
   <p>Para elegir una contraseña nueva en Flowix:</p>
   <p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=recovery">Restablecer contraseña</a></p>
   ```

4. Probá ambos correos con una cuenta de prueba. Configurá SMTP propio antes de abrir el registro al público; el servicio de correo predeterminado tiene restricciones y no está pensado para producción. Desactivá el rastreo de enlaces de esos correos si tu proveedor reescribe los enlaces de autenticación.

## 4. Configurar Vercel en un proyecto de prueba separado

1. Importá `leotezeira/flowix` en un proyecto de **staging** y usá la rama renovada como referencia. **Root Directory:** `apps/flowix-next`. **Framework Preset:** Next.js. Usá Node.js 22 o compatible con el paquete fijado en el lockfile.
2. En **Settings → Environment Variables** agregá las dos variables al entorno de prueba. Los valores salen de **Supabase → Connect** o **Project Settings → API Keys**. No pegues acá ni en GitHub contraseñas, claves privadas, `service_role` ni claves `sb_secret_*`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://TU-REFERENCIA.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_TU_CLAVE_PUBLICA
   ```

3. Volvé a desplegar después de configurar las variables. Ajustá **Site URL** y **Redirect URLs** de Supabase al dominio que vaya a recibir las confirmaciones.
4. Para desarrollo local, copiá `apps/flowix-next/.env.example` a `apps/flowix-next/.env.local` y completá esos mismos valores. Corré:

   ```sh
   cd apps/flowix-next
   npm ci
   npm run dev
   ```

Sin Supabase configurado, el inicio y `/menu/demo` se pueden recorrer, pero no se habilitan cuentas, pedidos reales ni el panel de comercios. La demo no guarda pedidos.

## 5. Probar antes de publicar

- Creá una cuenta de prueba en `/entrar`, confirmá el correo, ingresá y probá la recuperación.
- En `/panel`, creá un comercio de prueba. Agregá una categoría y un producto con un grupo de opciones. Publicá la carta y activá la recepción.
- Abrí el enlace o QR en otro navegador, hacé un pedido con una modalidad habilitada y comprobá que aparezca en el panel. Avanzalo hasta **Completado**. Probá cerrar la recepción manteniendo la carta visible.
- Creá una segunda cuenta de prueba y verificá que no vea el comercio ni el historial de la primera. Probá también desde un iPhone real.
- Antes de pasar a producción: configurá alertas de salud, copias de seguridad, retención de datos de pedidos y controles antispam adecuados al tráfico. Si el volumen lo requiere, agregá verificación o una barrera en el servidor. Los límites incluidos por comercio y teléfono ayudan a reducir duplicados y abuso simple, pero no verifican la titularidad del teléfono.

## Alcance y continuidad

- Esta versión permite publicar la carta, recibir pedidos y gestionarlos, **no cobra**. El catálogo admite imágenes con URL HTTPS existente; no incluye un nuevo administrador de archivos.
- No conecta Mercado Pago, planes de pago ni funciones de superadmin del sistema anterior. No reemplaces ese sistema hasta definir qué necesitás conservar, migrar y volver a probar.
- Para migrar desde Firebase o desde una base Supabase anterior, primero compará los esquemas. Importá solo el conjunto autorizado en una copia de prueba: comercios/propietarios, luego categorías y productos; tratá variantes, combos, pedidos, archivos y cuentas como una migración separada. No copies contraseñas ni asignes dueños a usuarios no verificados.
- Los archivos de entorno eliminados de la versión nueva pueden seguir en el historial público. Revisá y rotá la clave de Gemini y revocá las credenciales de Vercel que sigan vigentes. Reemplazá sus usos con variables del proveedor. No se reescribió el historial ni se revocaron credenciales por este cambio.

## Verificación local

```sh
npm ci --prefix apps/flowix-next
npm run typecheck --prefix apps/flowix-next
npm run test:db --prefix apps/flowix-next
npm run build --prefix apps/flowix-next
```

Las pruebas de base usan PostgreSQL local en WASM y simulan los roles de Supabase. No reemplazan probar Auth, Data API, correo y pedidos en el proyecto alojado.

Referencias: [Supabase con Next.js](https://supabase.com/docs/guides/getting-started/quickstarts/nextjs), [plantillas de correo](https://supabase.com/docs/guides/auth/auth-email-templates), [URLs de redirección](https://supabase.com/docs/guides/auth/redirect-urls), [seguridad de la API](https://supabase.com/docs/guides/api/securing-your-api) y [proyectos pausados](https://supabase.com/docs/guides/platform/free-project-pausing).
