import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'

/**
 * يحقن سياسة أمان المحتوى (CSP) في صفحات HTML:
 * - أثناء التطوير: 'unsafe-inline' للسكربتات (Vite HMR) و ws: للاتصال الحيّ.
 * - في بناء الإنتاج: script-src 'self' فقط بدون inline، ولا اتصال خارجي من الواجهة (كل الشبكة في العملية الرئيسية).
 * - img-src حسب الصفحة: القارئ يحتاج anireader:، والتطبيق يحتاج https: لأغلفة AniList.
 */
function cspPlugin(): Plugin {
  return {
    name: 'aniplayer-csp',
    transformIndexHtml(html, ctx) {
      const page = (ctx.filename ?? 'index.html').replace(/\\/g, '/').split('/').pop()
      const dev = Boolean(ctx.server)
      const directives = [
        "default-src 'self'",
        dev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        page === 'reader.html'
          ? "img-src 'self' data: anireader:"
          : page === 'player.html'
            ? "img-src 'self' data:"
            : "img-src 'self' data: https:",
        "font-src 'self' data:",
        dev ? "connect-src 'self' ws: http://localhost:*" : "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ]
      const meta = `<meta http-equiv="Content-Security-Policy" content="${directives.join('; ')}" />`
      return html.replace('</head>', `    ${meta}\n  </head>`)
    },
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
  },
  renderer: {
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          player: resolve(__dirname, 'src/renderer/player.html'),
          reader: resolve(__dirname, 'src/renderer/reader.html'),
        },
      },
    },
    plugins: [react(), tailwindcss(), cspPlugin()],
  },
})
