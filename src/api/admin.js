import { api } from './client'

/* Session */

export function login({ username, password, expiration }) {
  return api('/session', { method: 'POST', body: { username, password, expiration } })
}

export function logout() {
  return api('/session', { method: 'DELETE', auth: true })
}

export async function me(signal) {
  const res = await api('/auth/me', { auth: true, signal })
  return res.user
}

/* Edge Racers: the game server, every match and every real player (admin → Status) */

export function getEstadoJuego(signal) {
  return api('/juego/status', { auth: true, signal })
}

export function getPartidaJuego(id, signal) {
  return api(`/juego/status/partidas/${encodeURIComponent(id)}`, { auth: true, signal })
}

/**
 * Edge Racers: how many people really play (races on the phone, online or not), for the sponsors'
 * report (admin → Estadísticas). `desde`/`hasta`: "YYYY-MM-DD" (Hermosillo days)
 */
export function getEstadisticasJuego({ desde, hasta } = {}, signal) {
  const qs = new URLSearchParams(Object.entries({ desde, hasta }).filter(([, v]) => v)).toString()
  return api(`/juego/estadisticas${qs ? `?${qs}` : ''}`, { auth: true, signal })
}

/** Edge Racers right now: app open / racing (phones with internet) and today's peak */
export function getAhoraJuego(signal) {
  return api('/juego/ahora', { auth: true, signal })
}

/* Devices */

export async function listDevices(filtros = {}, signal) {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v !== undefined && v !== null && v !== '')
  ).toString()
  const res = await api(`/devices${qs ? `?${qs}` : ''}`, { auth: true, signal })
  return res.devices
}

export async function getDeviceTypes(signal) {
  const res = await api('/devices/types', { auth: true, signal })
  return res.types
}

/** { device, claimCode, expiresAt } */
export function createDevice(body) {
  return api('/devices', { method: 'POST', body, auth: true })
}

export async function updateDevice(deviceId, body) {
  const res = await api(`/devices/${deviceId}`, { method: 'PATCH', body, auth: true })
  return res.device
}

/** { device, claimCode, expiresAt } */
export function newClaimCode(deviceId) {
  return api(`/devices/${deviceId}/claim-code`, { method: 'POST', auth: true })
}

export async function revokeDevice(deviceId) {
  const res = await api(`/devices/${deviceId}/revoke`, { method: 'POST', auth: true })
  return res.device
}

export function deleteDevice(deviceId) {
  return api(`/devices/${deviceId}`, { method: 'DELETE', auth: true })
}
