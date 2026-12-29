/**
 * Picks up a project's page from the API and leaves it ready for "firebase deploy", with its own rules
 * (.github/workflows/publicar-proyecto.yml). The page was made by agents: it is only unpacked and checked.
 *   SITIO, LLAVE, VITE_API_URL   node scripts/publicar-proyecto.mjs <carpeta>
 * The rules are the ones the agents test with (portafolio_back/deploy/oficina/guiones/probar-app.mjs).
 */
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const { SITIO = '', LLAVE = '', VITE_API_URL = '' } = process.env
if (!/^[a-z0-9-]{1,30}$/.test(SITIO)) throw new Error('El nombre del sitio no es válido')
if (!/^[a-f0-9]{36}$/.test(LLAVE)) throw new Error('La llave no es válida')
const api = new URL(VITE_API_URL).origin

const carpeta = path.resolve(process.argv[2])
const pagina = path.join(carpeta, 'pagina')
mkdirSync(pagina, { recursive: true })

const res = await fetch(`${api}/api/oficina/sitios/${LLAVE}`)
if (!res.ok) throw new Error(`El API respondió ${res.status}`)
execFileSync('tar', ['-xzf', '-', '--no-same-owner', '--no-same-permissions'], { cwd: pagina, input: Buffer.from(await res.arrayBuffer()) })

// A link could take any file of this machine online with it
for (const f of readdirSync(pagina, { recursive: true })) {
  const info = lstatSync(path.join(pagina, f))
  if (!info.isFile() && !info.isDirectory()) throw new Error(`${f} no es un archivo`)
}
if (!lstatSync(path.join(pagina, 'index.html')).isFile()) throw new Error('Falta index.html')

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' data: blob: ${api}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // The design's board (/propuesta/diseno) opens its own screens in a frame
  "frame-ancestors 'self'",
].join('; ')
const hosting = {
  site: SITIO,
  public: 'pagina',
  ignore: ['**/.*'],
  rewrites: [{ source: '**', destination: '/index.html' }],
  headers: [
    {
      source: '**',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Cache-Control', value: 'no-cache' },
        // Test versions are only for whoever has the link
        ...(SITIO.includes('-prueba-') ? [{ key: 'X-Robots-Tag', value: 'noindex' }] : []),
      ],
    },
    // The design's board opens the screens isolated, without an origin: their fonts need this
    { source: '/propuesta/diseno/**', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] },
  ],
}
writeFileSync(path.join(carpeta, 'firebase.json'), JSON.stringify({ hosting }, null, 2))
console.log(`${SITIO}: lista para publicarse`)
