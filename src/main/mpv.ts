import { spawn, type ChildProcess } from 'node:child_process'
import { connect, type Socket } from 'node:net'

export interface MpvPropertyEvent {
  name: string
  data: unknown
}

export interface MpvClientHandlers {
  onProperty?: (event: MpvPropertyEvent) => void
  onEvent?: (event: string, payload: Record<string, unknown>) => void
  onExit?: (code: number | null) => void
}

const CONNECT_TIMEOUT_MS = 10_000

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** عميل mpv عبر أنبوب JSON IPC على ويندوز. */
export class MpvClient {
  private proc: ChildProcess | null = null
  private socket: Socket | null = null
  private buffer = ''
  private nextRequestId = 1
  private pending = new Map<number, { resolve: (data: unknown) => void; reject: (error: Error) => void }>()
  private exited = false
  private quitting = false

  constructor(
    private readonly exePath: string,
    private readonly args: string[],
    private readonly pipePath: string,
    private readonly handlers: MpvClientHandlers,
  ) {}

  async start(): Promise<void> {
    const debug = Boolean(process.env['ANIPLAYER_DEBUG_MPV'])
    const proc = spawn(this.exePath, [...this.args, `--input-ipc-server=${this.pipePath}`], {
      stdio: ['ignore', 'ignore', debug ? 'pipe' : 'ignore'],
      windowsHide: false,
    })
    this.proc = proc
    if (debug) {
      proc.stderr?.on('data', (chunk: Buffer) => process.stderr.write('[mpv] ' + chunk.toString('utf8')))
    }
    proc.on('error', () => {
      this.exited = true
      this.rejectAll('تعذّر بدء تشغيل mpv')
      this.handlers.onExit?.(-1)
    })
    proc.on('exit', (code) => {
      this.exited = true
      this.rejectAll('انتهت عملية mpv')
      if (!this.quitting) this.handlers.onExit?.(code)
    })

    const deadline = Date.now() + CONNECT_TIMEOUT_MS
    while (Date.now() < deadline) {
      if (this.exited) throw new Error('انتهت عملية mpv قبل الاتصال بها')
      try {
        const socket = await new Promise<Socket>((resolve, reject) => {
          const candidate = connect(this.pipePath)
          candidate.once('connect', () => resolve(candidate))
          candidate.once('error', (error) => {
            candidate.destroy()
            reject(error)
          })
        })
        this.socket = socket
        socket.on('data', (chunk: Buffer) => this.handleData(chunk))
        socket.on('error', () => undefined)
        return
      } catch {
        await delay(120)
      }
    }
    throw new Error('انتهت مهلة الاتصال بـ mpv')
  }

  private handleData(chunk: Buffer): void {
    this.buffer += chunk.toString('utf8')
    let newline: number
    while ((newline = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newline).trim()
      this.buffer = this.buffer.slice(newline + 1)
      if (!line) continue
      let message: Record<string, unknown>
      try {
        message = JSON.parse(line) as Record<string, unknown>
      } catch {
        continue
      }
      const requestId = message.request_id
      if (typeof requestId === 'number' && this.pending.has(requestId)) {
        const entry = this.pending.get(requestId)!
        this.pending.delete(requestId)
        if (message.error === 'success') {
          entry.resolve(message.data)
        } else {
          if (process.env['ANIPLAYER_DEBUG_MPV']) {
            console.error('[mpv-cmd]', String(message.error), 'for request', requestId)
          }
          entry.reject(new Error(`mpv: ${String(message.error)}`))
        }
        continue
      }
      if (message.event === 'property-change') {
        if (typeof message.name === 'string') {
          this.handlers.onProperty?.({ name: message.name, data: message.data })
        }
      } else if (typeof message.event === 'string') {
        this.handlers.onEvent?.(message.event, message)
      }
    }
  }

  command(...args: (string | number | boolean)[]): Promise<unknown> {
    if (!this.socket || this.exited) return Promise.reject(new Error('mpv غير متصل'))
    const id = this.nextRequestId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket!.write(`${JSON.stringify({ command: args, request_id: id })}\n`)
    })
  }

  async setProperty(name: string, value: string | number | boolean): Promise<void> {
    await this.command('set_property', name, value)
  }

  async observe(id: number, name: string): Promise<void> {
    await this.command('observe_property', id, name)
  }

  isRunning(): boolean {
    return Boolean(this.proc && !this.exited)
  }

  /** إغلاق لطيف ثم قتل قسري إذا لم يستجب. */
  quit(): void {
    if (this.exited) return
    this.quitting = true
    try {
      this.socket?.write(`${JSON.stringify({ command: ['quit'] })}\n`)
    } catch {
      // تجاهل
    }
    const proc = this.proc
    const timer = setTimeout(() => {
      if (proc && !this.exited) proc.kill()
    }, 1500)
    timer.unref()
  }

  /** قتل فوري (عند خروج التطبيق). */
  kill(): void {
    this.quitting = true
    if (this.proc && !this.exited) {
      try {
        this.proc.kill()
      } catch {
        // تجاهل
      }
    }
  }

  private rejectAll(reason: string): void {
    for (const entry of this.pending.values()) entry.reject(new Error(reason))
    this.pending.clear()
    this.socket?.destroy()
    this.socket = null
  }
}
