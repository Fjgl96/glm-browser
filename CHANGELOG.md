# Cambios

## 0.1.1 (1-ene-2027)
- Detener corta en el acto la espera de un reintento, sin hacer otro intento.
- La bitácora guarda solo los campos de la tabla de AGENTS.md para cada tipo de evento, con su tipo de valor (texto, número, sí/no o lista de textos); las métricas de tokens y «hay_key» se conservan. Los errores de red se limpian de la key antes de guardarse.
- Un tiempo agotado durante la espera de un reintento dice que el proveedor tardó demasiado.
- Justo antes de escribir, después del foco, se comprueba que el campo sigue en la página, tiene el foco, no es de contraseña, código o tarjeta, y conserva el texto que se leyó; si algo falla, no escribe.
- Solo los motivos de fin conocidos llegan a la bitácora; cualquier otro queda como «otro». Una prueba compara cada campo que la extensión escribe con la lista de su evento.
- La key guardada se mantiene solo con el mismo origen (protocolo, host y puerto).
- Antes de escribir en un campo, y otra vez después de darle el foco, se repite la revisión completa (también en textarea): si la página lo convirtió en uno de contraseña, código o tarjeta, o el foco quedó en otro campo, no escribe.
- Las pruebas siguen todo el grafo de archivos que Chrome carga desde manifest.json y panel.html (imports estáticos, por efecto y dinámicos) y comprueban que cada uno viaja en el paquete.
- Usa la base común yupana-core (carpeta `core/`) para las cifras, el reintento ante 429 y 5xx, las URL y los mensajes de error. Mismo comportamiento; el reintento ahora libera el cuerpo de la respuesta antes de esperar.
- El paquete para la tienda incluye `core/`, y una prueba comprueba que todo import de la extensión viaja en el paquete.

## 0.1.0 (1-ene-2027)
- Primera versión: panel lateral para Chrome y Edge (Manifest V3) con cuatro acciones: resumir, preguntar con citas, redactar un borrador para un campo o correo web, y reescribir con otro tono.
- Sin servidor: el panel llama directo al proveedor compatible con OpenAI. La key se guarda en `chrome.storage.local`.
- Lee la página solo con un clic; nunca lee contraseñas, códigos de un solo uso ni datos de tarjeta. Escribe en el campo solo con otro clic, y solo si el campo no cambió.
- Cifras comparadas por valor y reintento ante 429 y 5xx, con la misma lógica de Yupana para Word.
- Bitácora local con el formato común de Yupana, exportable como JSONL.
- `npm run empaquetar` arma el zip para la Chrome Web Store y Edge Add-ons.
