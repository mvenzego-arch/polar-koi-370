const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viaHost', {
  postMessage(message) {
    ipcRenderer.send('via-msg', message);
  },
  addEventListener(type, listener) {
    if (type !== 'message') return;
    ipcRenderer.on('via-host-msg', (_event, message) => {
      try { listener({ data: message }); } catch {}
    });
  }
});
