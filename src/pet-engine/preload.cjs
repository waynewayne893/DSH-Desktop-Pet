// Sandboxed preload — the ONLY bridge between renderer and main.
// Exposes narrowly-typed, read-only-with-callback APIs; no Node primitives leak.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  onSprite: (cb) => ipcRenderer.on('pet:sprite', (_e, payload) => cb(payload)),
  onFrame: (cb) => ipcRenderer.on('pet:frame', (_e, payload) => cb(payload)),
  onConfig: (cb) => ipcRenderer.on('pet:config', (_e, payload) => cb(payload)),
  dragStart: (pos) => ipcRenderer.send('pet:drag-start', pos),
  dragEnd: () => ipcRenderer.send('pet:drag-end'),
  click: () => ipcRenderer.send('pet:click'),
  dblclick: () => ipcRenderer.send('pet:dblclick'),
  ready: () => ipcRenderer.send('pet:ready'),
  spriteError: (info) => ipcRenderer.send('pet:sprite-error', info), // F05: broken-image degrade
});
