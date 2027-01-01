# Cambios

## 0.1.1 (1-ene-2027)
- Usa la base común yupana-core (carpeta `core/`) para las cifras, el reintento ante 429 y 5xx, las URL y los mensajes de error. Mismo comportamiento; el reintento ahora libera el cuerpo de la respuesta antes de esperar.
- El paquete para la tienda incluye `core/`, y una prueba comprueba que todo import de la extensión viaja en el paquete.

## 0.1.0 (1-ene-2027)
- Primera versión: panel lateral para Chrome y Edge (Manifest V3) con cuatro acciones: resumir, preguntar con citas, redactar un borrador para un campo o correo web, y reescribir con otro tono.
- Sin servidor: el panel llama directo al proveedor compatible con OpenAI. La key se guarda en `chrome.storage.local`.
- Lee la página solo con un clic; nunca lee contraseñas, códigos de un solo uso ni datos de tarjeta. Escribe en el campo solo con otro clic, y solo si el campo no cambió.
- Cifras comparadas por valor y reintento ante 429 y 5xx, con la misma lógica de Yupana para Word.
- Bitácora local con el formato común de Yupana, exportable como JSONL.
- `npm run empaquetar` arma el zip para la Chrome Web Store y Edge Add-ons.
