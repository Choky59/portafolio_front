import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { io } from 'socket.io-client'

/**
 * The office's socket (portafolio_back/src/oficina/socket.ts), on the API's server; in dev, through
 * the Vite proxy. Without a session it is a visitor: it only watches.
 *   estado      the last view the server sent (null until the first one)
 *   conectado   this browser ↔ server (estado.conectado is the server ↔ the agents' PC)
 */
export function useOficina({ sesion = null, alPerderSesion } = {}) {
  const estado = shallowRef(null)
  const conectado = ref(false)
  let socket = null

  onMounted(() => {
    const base = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
    socket = io(`${base}/oficina`, {
      auth: sesion ? { rol: 'admin', sesion } : { rol: 'publico' },
      transports: ['websocket'],
    })
    socket.on('connect', () => (conectado.value = true))
    socket.on('disconnect', () => (conectado.value = false))
    socket.on('connect_error', (e) => {
      conectado.value = false
      if (e.message === 'sesion') alPerderSesion?.()
    })
    socket.on('estado', (v) => (estado.value = v))
  })
  onBeforeUnmount(() => socket?.disconnect())

  /** Admin: sends an order → { ok, error?, proyectoId? } */
  async function accion(orden) {
    if (!socket?.connected) return { ok: false, error: 'No hay conexión con el servidor.' }
    try {
      return await socket.timeout(10000).emitWithAck('accion', orden)
    } catch {
      return { ok: false, error: 'El servidor no respondió.' }
    }
  }

  return { estado, conectado, accion }
}
