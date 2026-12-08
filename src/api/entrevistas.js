import { api } from './client'

/*
 * Copiloto de entrevistas: the interviews it listened to (one PC can have many), each with its
 * questions and answers, to review them and write the feedback (portafolio_back routes/entrevistas)
 */

/** { entrevistas: [{ id, sala, salaNombre, titulo, empresa, puesto, estado, inicio, fin, preguntas, … }], total } */
export function listarEntrevistas({ sala, limite, saltar } = {}, signal) {
  const qs = new URLSearchParams(
    Object.entries({ sala, limite, saltar }).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString()
  return api(`/entrevistas${qs ? `?${qs}` : ''}`, { auth: true, signal })
}

/** The interview with `lista`: [{ id, pregunta, texto, tipo, ejemplo, nota, ms, en }] */
export async function obtenerEntrevista(id, signal) {
  const res = await api(`/entrevistas/${encodeURIComponent(id)}`, { auth: true, signal })
  return res.entrevista
}

export async function crearEntrevista(body) {
  const res = await api('/entrevistas', { method: 'POST', auth: true, body })
  return res.entrevista
}

/** { titulo, empresa, puesto, notas, retroalimentacion, estado } (only what changes) */
export async function actualizarEntrevista(id, body) {
  const res = await api(`/entrevistas/${encodeURIComponent(id)}`, { method: 'PATCH', auth: true, body })
  return res.entrevista
}

export function borrarEntrevista(id) {
  return api(`/entrevistas/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true })
}

export async function notaDePregunta(id, preguntaId, nota) {
  const res = await api(`/entrevistas/${encodeURIComponent(id)}/preguntas/${encodeURIComponent(preguntaId)}`, {
    method: 'PATCH',
    auth: true,
    body: { nota },
  })
  return res.pregunta
}

export function borrarPregunta(id, preguntaId) {
  return api(`/entrevistas/${encodeURIComponent(id)}/preguntas/${encodeURIComponent(preguntaId)}`, {
    method: 'DELETE',
    auth: true,
  })
}
