// DOM mínimo para probar lib/pagina.js en Node: solo lo que esas funciones usan.
export class Rango {
  constructor(el = null, inicio = 0, fin = 0) { this.el = el; this.inicio = inicio; this.fin = fin; this.todo = false; }
  get collapsed() { return !this.todo && this.inicio === this.fin; }
  get commonAncestorContainer() { return this.el; }
  cloneRange() { const r = new Rango(this.el, this.inicio, this.fin); r.todo = this.todo; return r; }
  selectNodeContents(el) { this.el = el; this.todo = true; }
}

export class Elemento {
  constructor(doc, tag, props = {}) {
    this.doc = doc; this.tagName = tag.toUpperCase(); this.attrs = {}; this.eventos = []; this.isConnected = true;
    this.parentElement = null; this.isContentEditable = false; this.value = ''; this.innerText = ''; this.type = '';
    Object.assign(this, props);
    if (this.tagName === 'INPUT' && !props.type) this.type = 'text';
  }
  get textContent() { return this.innerText; }
  set textContent(v) { this.innerText = v; }
  getAttribute(n) { return this.attrs[n] === undefined ? null : this.attrs[n]; }
  focus() { this.doc.activeElement = this; }
  contains(x) { return x === this; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  dispatchEvent(e) { this.eventos.push(e.type); return true; }
}

export function crearDocumento({ titulo = 'Página', cuerpo = '', secciones = {}, insertText = true } = {}) {
  const doc = { title: titulo, activeElement: null, comandos: [] };
  doc.body = new Elemento(doc, 'body', { innerText: cuerpo });
  doc.documentElement = new Elemento(doc, 'html');
  doc.activeElement = doc.body;
  const porSelector = {};
  for (const [sel, texto] of Object.entries(secciones)) porSelector[sel] = new Elemento(doc, sel.replace(/\W/g, '') || 'div', { innerText: texto });
  doc.querySelector = sel => porSelector[sel] || null;
  doc.createRange = () => new Rango();
  let rangoActual = null;
  const seleccion = {
    texto: '',
    get rangeCount() { return rangoActual ? 1 : 0; },
    getRangeAt() { return rangoActual; },
    removeAllRanges() { rangoActual = null; },
    addRange(r) { rangoActual = r; },
    toString() { return this.texto; },
  };
  const win = { getSelection: () => seleccion, __yupana: undefined, find: () => false };
  doc.execCommand = (cmd, _ui, t) => {
    doc.comandos.push(cmd);
    if (!insertText || cmd !== 'insertText') return false;
    const el = doc.activeElement;
    if (el.isContentEditable) {
      const r = rangoActual;
      if (!r || r.todo) el.innerText = t;
      else el.innerText = el.innerText.slice(0, r.inicio) + t + el.innerText.slice(r.fin);
    } else {
      const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
      el.value = el.value.slice(0, a) + t + el.value.slice(b);
    }
    return true;
  };
  return {
    doc, win, seleccion,
    elemento: (tag, props) => new Elemento(doc, tag, props),
    seleccionar(el, inicio, fin, texto = '') { rangoActual = new Rango(el, inicio, fin); seleccion.texto = texto; },
    instalar() { globalThis.document = doc; globalThis.window = win; },
  };
}
