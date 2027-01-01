# Publicación en la Chrome Web Store y en Edge Add-ons

Nada de esto se publica sin el sí de Francisco. Este documento deja listos los textos y respuestas que piden los formularios.

## Paquete
`npm run empaquetar` → `dist/glm-browser-<versión>.zip`. Es el mismo zip para las dos tiendas.

## Chrome Web Store
Requisitos de la cuenta: registrarse como desarrollador en el Chrome Web Store Developer Dashboard (tiene un pago único de registro que cobra Google) y verificar el correo de contacto. Ese trámite y el pago los hace Francisco.

**Nombre:** Yupana: IA con tu propio modelo
**Resumen (132 caracteres):** el `description` del manifiesto.
**Categoría:** Herramientas (Tools) o Productividad.
**Idioma:** español.

**Descripción larga:**

> Yupana es un asistente de IA gratis y de código abierto en el panel lateral del navegador, que trabaja con el modelo que tú elijas: GLM, DeepSeek, OpenRouter, el servidor de tu universidad o un modelo en tu PC.
>
> Resume la página que lees, responde preguntas sobre ella con citas que puedes ubicar, redacta borradores para formularios y correos web, y reescribe textos con otro tono sin cambiar las cifras.
>
> Pensado para dar acceso: cada persona o institución usa su propia cuenta de IA y su propia infraestructura, sin pagar a intermediarios.
>
> Privacidad: Yupana lee la página solo cuando haces clic y la envía solo a tu proveedor. Nunca lee contraseñas ni datos de tarjeta. Nada se escribe en la página sin tu clic. Tu key se guarda solo en este navegador. Sin servidores propios y sin analítica.
>
> Código: https://github.com/Fjgl96/glm-browser

**Imágenes:** ícono 128 (`img/icono-128.png`), imagen promocional chica 440x280 (`docs/tienda/promo-440x280.png`) y al menos una captura de 1280x800 del panel en uso (pendiente: tomarla con la extensión cargada y un modelo real).

**Propósito único (single purpose):** Asistente de IA que trabaja sobre la página abierta: resumirla, responder preguntas sobre ella y ayudar a escribir en sus campos, con el modelo que configura la persona.

**Justificación de permisos:**

| Permiso | Justificación |
|---|---|
| activeTab | Leer la pestaña en la que la persona hizo clic en el ícono, usó Alt+Y o el menú contextual, para resumirla o responder sobre ella. |
| scripting | Extraer el texto de la página y escribir el borrador aprobado en el campo activo, solo después de un clic de la persona. |
| sidePanel | Mostrar la interfaz en el panel lateral. |
| storage | Guardar en el dispositivo la configuración del modelo (URL, nombre, API key) y una bitácora técnica local. |
| contextMenus | Ofrecer «Abrir Yupana en esta página» en el menú contextual. |
| Acceso opcional a sitios | Se pide en tiempo de uso: el dominio del proveedor de IA que elige la persona (para enviarle los pedidos), y, solo si la persona lo acepta, todas las páginas, para leer sin tener que hacer clic en el ícono en cada una. |

**¿Usa código remoto?** No. Todo el JavaScript va en el paquete.

**Datos (Privacy practices):**
- Recoge: «Contenido del sitio web» (texto de la página y de los campos), solo para la función principal, enviado al proveedor que elige la persona. «Información de autenticación»: la API key, guardada solo en el dispositivo.
- Certificaciones: no se venden datos; no se usan ni transfieren para fines ajenos a la función única; no se usan para evaluar crédito.
- **URL de la política de privacidad:** https://github.com/Fjgl96/glm-browser/blob/main/PRIVACIDAD.md (o una página en fjgl96.github.io/yupana si se prefiere).

## Edge Add-ons (después)
Cuenta en Microsoft Partner Center (programa de Edge, sin costo de registro). Se sube el mismo zip. Los textos, imágenes, justificación de permisos y política de privacidad son los mismos. Edge acepta el panel lateral de Chrome (`side_panel` y `chrome.sidePanel`).
