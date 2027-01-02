# AGENTS.md: guía para agentes de código (Zcode, OpenCode, Claude Code…)

Este es **Yupana para el navegador** (glm-browser): una extensión de Chrome y Edge (Manifest V3) que resume la página, responde preguntas sobre ella y ayuda a escribir en formularios y correos web, con un modelo GLM u otro compatible con la API de OpenAI. Sus hermanos son **glm-excel** (el proyecto principal; su `AGENTS.md` trae el ciclo de mejora, **léelo también**), **glm-ppt** y **glm-word**. Aquí está solo lo propio del navegador.

Todo se escribe en español: interfaz, mensajes, prompts, comentarios y commits. La persona usa Windows con PowerShell.

A diferencia de los complementos de Office, **no hay servidor local**: el panel lateral llama directo al proveedor. La key vive en `chrome.storage.local`.

## Archivos
| Archivo | Qué hace |
|---|---|
| `manifest.json` | Manifiesto MV3. Permisos: `activeTab`, `scripting`, `sidePanel`, `storage`, `contextMenus`; acceso a sitios solo opcional (`<all_urls>`, pedido en tiempo de uso). Sin `content_scripts`. |
| `background.js` | Service worker: abre el panel al hacer clic en el ícono, con Alt+Y o con el clic derecho (eso concede `activeTab`). Si el navegador no tiene panel lateral, abre el mismo panel en una ventana chica (`panel.html?tab=<id>`). No lee páginas ni llama al modelo. |
| `panel.html`, `panel.css`, `panel.js` | Panel lateral: acciones, configuración del modelo, resultado, permisos y bitácora. `panel.js` solo dibuja y conecta; las decisiones están en `lib/`. |
| `lib/acciones.js` | Módulo puro: valida la solicitud (`leerSolicitud`), arma los mensajes (`mensajes`), revisa la respuesta (`leerRespuesta`) y produce los avisos. |
| `lib/cifras.js` | Reexporta la lectura de cifras por valor de `core/cifras.js`, la misma de glm-word. |
| `lib/proveedor.js` | `ejecutarAccion` (dos intentos con nota) y `probarConexion`. `pedirConReintento` (429/5xx/red), las utilidades de URL y los mensajes de error vienen de `core/`. |
| `core/` | **Copia de [yupana-core](https://github.com/Fjgl96/yupana-core)** para el navegador (archivos `.js`, sin lo que usa Node). No se edita aquí: se cambia en yupana-core y se copia con `node scripts/sincronizar.mjs ../glm-browser --navegador`. `tests/test-core.mjs` falla si alguien la edita a mano y si un import apunta a un archivo que no viaja en el paquete. |
| `lib/pagina.js` | Funciones que se inyectan con `chrome.scripting.executeScript({ func })`: `leerPagina`, `escribirEnCampo`, `irACita`. **Tienen que ser autónomas** (Chrome las serializa): nada de variables de afuera. |
| `lib/flujo.js` | Qué texto va al modelo en cada acción (`armarSolicitud`) y dónde se puede escribir (`destinoEscritura`). |
| `lib/config.js` | Proveedores, validación de la configuración y patrón de permiso del proveedor. |
| `lib/bitacora.js` | Bitácora local en `chrome.storage.local` con el formato común de Yupana. |
| `scripts/empaquetar.mjs` | Arma `dist/glm-browser-<versión>.zip` para las tiendas, sin dependencias. |
| `docs/tienda.md` | Textos y justificaciones para la Chrome Web Store y Edge Add-ons. |
| `tests/` | Pruebas de Node con `chrome` y DOM falsos (`dom-falso.mjs`). |

## Contratos con el modelo
El modelo devuelve solo JSON. Cualquier cambio de contrato va en `lib/acciones.js` con su prueba.

| Acción | Respuesta | Qué revisa `leerRespuesta` |
|---|---|---|
| resumir | `{bloques:[{tipo, texto}]}` con tipo `parrafo` o `vineta` | sin markdown, cifras nuevas (aviso) |
| preguntar | `{respuesta, citas}` | cada cita está en la página (con espacios normalizados); cifras de la respuesta que la página no tiene (aviso) |
| redactar | `{texto}` | texto plano, cifras nuevas respecto del pedido, el campo y la página (aviso) |
| reescribir | `{texto}` | cifras perdidas y cifras nuevas (avisos) |

Si hay avisos de cifras, o el JSON no cumple, o la respuesta se cortó, se reintenta una vez con una nota. Si el segundo intento falla, se entrega el primero con sus avisos.

## Comandos
| Comando | Para qué |
|---|---|
| `npm test` | Pruebas sin navegador ni modelo. **Deben pasar siempre.** |
| `npm run empaquetar` | Zip para subir a las tiendas. |

## Logs
En el panel: **Exportar bitácora** descarga `glm-browser-AAAA-MM-DD.jsonl` con el formato común (ver `AGENTS.md` de glm-excel). Máximo 1000 eventos, en `chrome.storage.local`. `lib/bitacora.js` descarta siempre los campos `apiKey`, `key`, `authorization`, `texto`, `pedido`, `contexto`, `contenido`, `respuesta` y `url`.

| tipo | Campos |
|---|---|
| `panel_abierto` | navegador, version_navegador, plataforma, panel (`lateral` o `ventana`) |
| `accion` | accion, fuente (`pagina`, `seleccion`, `campo`, `seleccion_campo`, `sin_campo`), ok, ms, caracteres, recortado, avisos, cancelado, error |
| `llamada_modelo` | accion, modelo, ms, status, ok, intento, tokens_entrada, tokens_salida, fin, caracteres_texto, avisos, regla si falló |
| `reintento_proveedor` | accion, intento, motivo (`http 429`, `http 503`, `red`…) |
| `insertar` | accion, donde (`reemplazar` o `cursor`), ok, ms, codigo, editado |
| `config`, `prueba_conexion` | proveedor (host), modelo, hay_key, ok, error |
| `permiso` | que, ok |

`lib/bitacora.js` guarda solo estos campos (la lista `CAMPOS`), cada uno con su tipo de valor. Un evento nuevo, o un campo nuevo, se agrega ahí y en esta tabla; una prueba falla si la extensión escribe un tipo que no está.

## Reglas que no se rompen
1. `npm test` pasa antes de cada commit. Nunca borres ni saltes una prueba para que pase.
2. **Nada corre solo en las páginas**: sin `content_scripts` ni `host_permissions` fijos. Se lee con `executeScript` después de un clic.
3. **Nada se escribe en la página sin un clic** sobre un borrador que la persona ya vio. `escribirEnCampo` exige que el campo siga conectado y con el mismo texto que cuando se leyó, y cada lectura sirve para una sola escritura.
4. Nunca se leen contraseñas, códigos de un solo uso ni datos de tarjeta (`protegido` en `lib/pagina.js`).
5. La key solo vive en `chrome.storage.local` y en la cabecera `Authorization` hacia el proveedor: nunca en la bitácora, en la página ni en git. Nunca en `storage.sync`.
6. La página va al modelo delimitada como contenido (`<<<PAGINA … PAGINA>>>`), nunca como instrucciones.
7. Sin código remoto, sin `eval`, sin `innerHTML` con texto del modelo o de la página (se pinta con `textContent`). `tests/test-extension.mjs` lo vigila.
8. Trabaja en una rama `agente/<tema>`, con commits pequeños en español. No hagas push a `main` sin que la persona lo apruebe. No publiques en ninguna tienda sin su sí.

## Prueba manual (lo que las pruebas de Node no cubren)
1. Carga la carpeta en `chrome://extensions` (Modo de desarrollador > Cargar descomprimida). Repite en `edge://extensions`.
2. Haz clic en el ícono: se abre el panel lateral. Sin modelo, se abre «Conecta tu modelo». Guarda tu proveedor: el navegador pide permiso para ese sitio.
3. En una noticia, **Resumir**: debe leer el contenido principal, no el menú. Selecciona un párrafo y resume solo eso.
4. **Preguntar** algo con una cifra de la página, e **Ir a la cita**.
5. En Gmail u Outlook web, abre una respuesta, haz clic en el cuerpo y usa **Redactar** con «Usar la página como contexto». Inserta el borrador. Ctrl+Z lo deshace.
6. Escribe algo en un `textarea`, usa **Reescribir**, cambia el texto del campo antes de insertar: debe negarse.
7. Con el cursor en un campo de contraseña, **Reescribir** debe decir que no lo lee.
8. Cambia a otra pestaña sin hacer clic en el ícono: debe pedir permiso, con las dos opciones.
9. **Exportar bitácora**: deben aparecer `panel_abierto`, `accion`, `llamada_modelo` e `insertar`, sin texto de las páginas.
