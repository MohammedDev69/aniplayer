export type PageId = 'home' | 'anime' | 'manga' | 'settings'

export interface AppInfo {
  name: string
  version: string
  dbPath: string
  electron: string
  node: string
  chrome: string
}

export interface LibraryStats {
  titles: number
  anime: number
  manga: number
  files: number
  inProgress: number
  completed: number
}

/** الواجهة الوحيدة المتاحة للـ renderer عبر preload. */
export interface Api {
  getAppInfo(): Promise<AppInfo>
  getStats(): Promise<LibraryStats>
  getSetting(key: string): Promise<string | null>
  setSetting(key: string, value: string): Promise<void>
}
