# Política de privacidad de Yupana para el navegador

Última actualización: 1 de enero de 2027.

Yupana para el navegador (la extensión «Yupana: IA con tu propio modelo», repositorio `glm-browser`) es gratuita y de código abierto. No tiene servidores propios ni recoge datos de quien la usa.

## Qué datos toca y adónde van

- **Contenido de la página.** Cuando haces clic en una acción (Resumir, Preguntar, Redactar o Reescribir), la extensión lee el texto de la pestaña activa, lo que seleccionaste y el texto del campo donde está el cursor. Ese texto se envía solo al proveedor de IA que tú configuraste (por ejemplo, Z.ai, DeepSeek, OpenRouter, un servidor de tu institución o un modelo en tu PC), para responder a tu pedido. No se envía a nadie más.
- **Lo que nunca lee.** Campos de contraseña, códigos de un solo uso y campos de datos de tarjeta.
- **Configuración del modelo.** La URL de la API, el nombre del modelo y tu API key se guardan solo en este navegador (`chrome.storage.local`, que no se sincroniza con tu cuenta). La key viaja solo a tu proveedor, en cada pedido.
- **Bitácora.** Para diagnosticar fallas, la extensión guarda en este navegador un registro técnico (qué acción, si funcionó, cuánto tardó, cuántos caracteres, qué avisos). Nunca guarda la key, el texto de la página, tu pedido, lo que escribe el modelo ni las direcciones que visitas. Se guardan como máximo 1000 eventos. Puedes exportarla o vaciarla desde el panel. No se envía a ningún lado.

## Lo que no hace

- No vende ni transfiere datos a terceros.
- No usa los datos para publicidad, perfiles ni para evaluar crédito.
- No lee páginas por su cuenta ni en segundo plano: no tiene scripts que se ejecuten solos.
- No escribe en ninguna página sin tu clic sobre un borrador que ya viste.

## Tu proveedor de IA

Lo que pasa con el texto después de llegar a tu proveedor lo rige la política de ese proveedor. Si el contenido es sensible, elige un proveedor o un servidor institucional que cumpla tus reglas, o un modelo en tu PC.

## Cómo borrar todo

En el panel: **Modelo > Borrar** elimina la URL, el modelo y la key; **Vaciar bitácora** elimina el registro. Desinstalar la extensión borra todo lo que guardó.

## Contacto

Preguntas o reportes: abre un issue en https://github.com/Fjgl96/glm-browser/issues.
