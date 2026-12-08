import { io } from 'socket.io-client'

/**
 * The interview copilot's socket (portafolio_back/src/entrevista/socket.ts), entered with the
 * admin session. It runs on the game server (VITE_JUEGO_URL, the home Linux server);
 * VITE_ENTREVISTA_URL empty (npm run dev:entrevista) = this same host, the local back through the
 * Vite proxy.
 */
export function conectarEntrevista(token) {
  const env = import.meta.env
  const base = (env.VITE_ENTREVISTA_URL ?? (env.VITE_JUEGO_URL || env.VITE_API_URL || '')).replace(/\/+$/, '')
  return io(`${base}/entrevista`, { auth: { sesion: token, rol: 'pantalla' }, transports: ['websocket'] })
}

/** "hace 3 min", "hace 2 h" */
export function hace(iso, ahora = Date.now()) {
  const s = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  return `hace ${Math.round(s / 3600)} h`
}
