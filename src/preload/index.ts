import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Api, PlayerState, ReaderState } from '../shared/types'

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

  startPlayer: (titleId, number) => ipcRenderer.invoke('player:start', titleId, number),
  getPlayerState: () => ipcRenderer.invoke('player:state'),
  onPlayerEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, state: PlayerState) => callback(state)
    ipcRenderer.on('player:event', listener)
    return () => {
      ipcRenderer.removeListener('player:event', listener)
    }
  },
  sendPlayerCommand: (command) => {
    ipcRenderer.invoke('player:command', command).catch((error: unknown) => console.error(error))
  },
  playerWindowAction: (action) => {
    ipcRenderer.invoke('player:window', action).catch((error: unknown) => console.error(error))
  },
  getMpvStatus: () => ipcRenderer.invoke('player:mpv-status'),

  setProgress: (titleId, number, watched) => ipcRenderer.invoke('progress:set', titleId, number, watched),
  getContinueWatching: () => ipcRenderer.invoke('library:continue'),
  onDataChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('data:changed', listener)
    return () => {
      ipcRenderer.removeListener('data:changed', listener)
    }
  },

  startReader: (titleId, number) => ipcRenderer.invoke('reader:start', titleId, number),
  getReaderState: () => ipcRenderer.invoke('reader:state'),
  onReaderEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, state: ReaderState) => callback(state)
    ipcRenderer.on('reader:event', listener)
    return () => {
      ipcRenderer.removeListener('reader:event', listener)
    }
  },
  sendReaderCommand: (command) => {
    ipcRenderer.invoke('reader:command', command).catch((error: unknown) => console.error(error))
  },
  readerWindowAction: (action) => {
    ipcRenderer.invoke('reader:window', action).catch((error: unknown) => console.error(error))
  },

  refreshMetadata: () => ipcRenderer.invoke('library:refresh-metadata'),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
}

contextBridge.exposeInMainWorld('api', api)
