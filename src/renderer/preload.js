const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  saveJSON: async (defaultName, data) => {
    return await ipcRenderer.invoke('save-json', { defaultName, data });
  },
  saveFile: async (defaultName, content) => {
    return await ipcRenderer.invoke('save-file', { defaultName, content });
  },
  openExternal: async (url) => {
    try { await ipcRenderer.invoke('open-external', url); } catch { }
  }
});

