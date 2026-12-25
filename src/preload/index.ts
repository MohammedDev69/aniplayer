import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/types'

const api: Api = {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  getStats: () => ipcRenderer.invoke('library:stats'),
  getSetting: (key) => ipcRenderer.invoke('settings:get', key),
  setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value),

  searchMedia: (query, kind) => ipcRenderer.invoke('anilist:search', query, kind),
  getMediaDetails: (anilistId, kind) => ipcRenderer.invoke('anilist:details', anilistId, kind),

  pickFolder: () => ipcRenderer.invoke('dialog:pick-folder'),
  previewSource: (input) => ipcRenderer.invoke('preview:source', input),

  addTitle: (input) => ipcRenderer.invoke('library:add', input),
  addSource: (titleId, source) => ipcRenderer.invoke('library:add-source', titleId, source),
  updateSource: (sourceId, patch) => ipcRenderer.invoke('library:update-source', sourceId, patch),
  removeSource: (sourceId) => ipcRenderer.invoke('library:remove-source', sourceId),
  removeTitle: (titleId) => ipcRenderer.invoke('library:remove-title', titleId),
  rescan: (titleId) => ipcRenderer.invoke('library:rescan', titleId),

  listLibrary: () => ipcRenderer.invoke('library:list'),
  getTitle: (titleId) => ipcRenderer.invoke('library:get', titleId),
}

contextBridge.exposeInMainWorld('api', api)
