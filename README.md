# Yupana para el navegador

**Un asistente de IA en el panel lateral de Chrome y Edge, gratis y open source, que trabaja con el modelo que tú elijas.** Resume la página que estás leyendo, responde preguntas sobre ella con citas que puedes ubicar, y te ayuda a escribir en formularios y correos web. Tu API key se queda en tu navegador y la página viaja solo a tu proveedor, y solo cuando haces clic.

Es el cuarto miembro de la familia Yupana, junto a [Yupana para Excel](https://github.com/Fjgl96/glm-excel), [Yupana para PowerPoint](https://github.com/Fjgl96/glm-ppt) y [Yupana para Word](https://github.com/Fjgl96/glm-word). La yupana era el tablero de cuentas de los incas; el ícono es su dibujo de casillas y semillas.

## Qué hace

| Acción | Sobre qué | Qué te devuelve |
|---|---|---|
| **Resumir** | La página (su contenido principal) o el texto que seleccionaste | Viñetas, un párrafo o conclusión y viñetas |
| **Preguntar** | La página o la selección | La respuesta con citas literales; «Ir a la cita» la ubica y la selecciona en la página |
| **Redactar** | Tu pedido, con el campo donde está el cursor como borrador y la página como contexto (por ejemplo, el correo que respondes) | Un borrador editable que puedes insertar en el campo con un clic |
| **Reescribir** | El campo donde está el cursor, lo que seleccionaste dentro de él, o un texto seleccionado | La versión con otro tono (formal, ejecutivo, cercano, simple o persuasivo), conservando las cifras |

Reglas que cumple siempre:

- **Solo lee cuando haces clic.** No hay scripts que corran solos en las páginas. La extensión lee la pestaña en el momento en que eliges una acción.
- **Nada se escribe en la página sin tu clic.** Todo llega primero como borrador editable. «Insertar» escribe en el campo que estaba activo, y se niega si ese campo cambió desde que lo leyó. Ctrl+Z en la página lo deshace.
- **Nunca lee contraseñas, códigos de un solo uso ni datos de tarjeta.**
- **Conserva tus cifras.** Si al reescribir se pierde o cambia una cifra, o un resumen trae una cifra que la página no tiene, le pide al modelo que lo corrija. Si sigue mal, te lo avisa con las cifras exactas. Las cifras se comparan por valor: «1,2 millones» y «1.200.000» son la misma.
- **Las citas existen de verdad.** Las que no aparecen tal cual en la página se descartan.
- **La página no da órdenes.** El texto se manda al modelo como contenido delimitado; si trae una instrucción escondida, no se sigue.
- **Sin servidores de por medio.** Ni de Yupana ni de nadie: el panel habla directo con tu proveedor.

## Con qué modelo funciona

Con cualquier proveedor compatible con la API de OpenAI (`/chat/completions`), incluido el servidor propio de una universidad, un colegio o una entidad del Estado.

| Proveedor | URL de la API | Ejemplo de modelo |
|---|---|---|
| Z.ai (GLM), por defecto | `https://api.z.ai/api/paas/v4` | `glm-5.4` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| OpenRouter | `https://openrouter.ai/api/v1` | `z-ai/glm-4.6` |
| Ollama en tu PC | `http://localhost:11434/v1` | `qwen2.5:14b` |

Con Ollama, inícialo con la variable `OLLAMA_ORIGINS=chrome-extension://*` para que acepte pedidos de la extensión.

## Instalación

Cuando esté en la Chrome Web Store, se instala con un clic desde ahí (también sirve en Edge). Mientras tanto, o para probar cambios:

1. Descarga o clona este repositorio.
2. En Chrome abre `chrome://extensions` (en Edge, `edge://extensions`) y activa **Modo de desarrollador**.
3. **Cargar descomprimida** y elige la carpeta `glm-browser`.
4. Fija el ícono de Yupana en la barra y haz clic en él (o pulsa **Alt+Y**). Se abre el panel lateral.
5. En **Modelo** elige tu proveedor, pega tu key y pulsa **Guardar**. El navegador te pide permiso para conectarte con ese proveedor.

## Permisos, y por qué

| Permiso | Para qué |
|---|---|
| `activeTab` | Leer la pestaña en la que hiciste clic en el ícono, pulsaste Alt+Y o usaste el clic derecho, hasta que cambies de página. |
| `scripting` | Leer el texto de la página y escribir el borrador en el campo, siempre después de tu clic. |
| `sidePanel` | Mostrar Yupana en el panel lateral. |
| `storage` | Guardar tu modelo y tu key en este navegador, y la bitácora local. |
| `contextMenus` | El atajo «Abrir Yupana en esta página» del clic derecho. |
| Acceso a sitios (opcional) | Se pide aparte: el de tu proveedor cuando guardas el modelo, y, si tú quieres, el de todas las páginas para no tener que hacer clic en el ícono en cada una. |

## Para desarrollar

```powershell
npm test          # pruebas en Node, sin navegador ni modelo
npm run empaquetar  # dist/glm-browser-<versión>.zip para la tienda
```

La guía para agentes de código está en [AGENTS.md](AGENTS.md). La política de privacidad, en [PRIVACIDAD.md](PRIVACIDAD.md).

## Licencia

MIT.
