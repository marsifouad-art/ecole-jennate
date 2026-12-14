const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ecoleJennateAuthStorage', {
  getItem: (key) => ipcRenderer.invoke('ecole-jennate-auth-storage:get', key),
  setItem: (key, value) =>
    ipcRenderer.invoke('ecole-jennate-auth-storage:set', key, value),
  removeItem: (key) =>
    ipcRenderer.invoke('ecole-jennate-auth-storage:remove', key),
});
