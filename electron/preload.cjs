const { contextBridge, ipcRenderer, webUtils } = require('electron')
contextBridge.exposeInMainWorld('kairotecDesktop', {
  isDesktop: true,
  onUpdateReady: cb => ipcRenderer.on('kairotec:update-ready', (_e, v) => cb(v)),
  restart: () => ipcRenderer.send('kairotec:restart'),
  onQuick: cb => ipcRenderer.on('kairotec:quick', () => cb()),
  prefs: p => ipcRenderer.invoke('kairotec:prefs', p),
  outlook: () => ipcRenderer.invoke('kairotec:outlook'),
  fetch: req => ipcRenderer.invoke('kairotec:fetch', req),
  backup: json => ipcRenderer.invoke('kairotec:backup', json),
  backupDir: () => ipcRenderer.invoke('kairotec:backup-dir'),
  open: target => ipcRenderer.invoke('kairotec:open', target),
  pathOf: file => { try { return webUtils.getPathForFile(file) } catch { return '' } },
})
