// Service worker de Yupana: abre el panel lateral. Hacer clic en el ícono (o Alt+Y, o clic derecho > Abrir Yupana)
// le da a la extensión permiso de leer ESA pestaña (activeTab) hasta que cambies de página. No lee nada por sí solo:
// la lectura la pide el panel cuando haces clic en una acción.

const MENU = 'yupana-abrir';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: MENU, title: 'Abrir Yupana en esta página', contexts: ['page', 'selection', 'editable'] });
  // El clic en el ícono lo maneja onClicked (así Chrome concede activeTab); el panel no se abre solo.
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
});

function abrir(tab) {
  if (!tab) return;
  // sidePanel.open tiene que llamarse en el mismo gesto del usuario, sin esperar nada antes.
  if (chrome.sidePanel && chrome.sidePanel.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => abrirVentana(tab));
  } else {
    abrirVentana(tab);
  }
  // Si el panel ya estaba abierto, se entera de que hay una página nueva para leer.
  chrome.runtime.sendMessage({ tipo: 'pagina_activa', tabId: tab.id }).catch(() => {});
}

// Respaldo para navegadores sin panel lateral: el mismo panel en una ventana chica, atada a la pestaña.
function abrirVentana(tab) {
  chrome.windows.create({ url: chrome.runtime.getURL('panel.html?tab=' + tab.id), type: 'popup', width: 420, height: 720 }).catch(() => {});
}

chrome.action.onClicked.addListener(abrir);
chrome.contextMenus.onClicked.addListener((info, tab) => { if (info.menuItemId === MENU) abrir(tab); });
