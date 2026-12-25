import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('overlayEditor', {
  setLayout: (orientation, id, layout) => ipcRenderer.invoke('overlay:position', { orientation, id, layout }),
  setLocked: (orientation, id, locked) => ipcRenderer.invoke('overlay:position', { orientation, id, locked })
});
