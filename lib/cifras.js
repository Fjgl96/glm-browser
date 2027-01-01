// Cifras: cada número se lee como VALOR, con su formato regional y su escala, y se compara por valor.
// «1,2 millones», «1.2 millones» y «1.200.000» son la misma cifra; «2,500» y «25», o «10 %» y «1 %», no.
// La lectura vive en yupana-core (core/cifras.js), la misma de Yupana para Word. Este archivo solo la reexporta.
export { valorNumero, numeros, cifras, faltantes } from '../core/cifras.js';
