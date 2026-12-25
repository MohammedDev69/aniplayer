import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/types'

const api: Api = {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  getStats: () => ipcRenderer.invoke('library:stats'),
  getSetting: (key) => ipcRenderer.invoke('settings:get', key),
  setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value),
}

contextBridge.exposeInMainWorld('api', api)
