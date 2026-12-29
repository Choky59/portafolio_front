import { CLAVES_EMOCION } from '../pulso/emociones.js'

/**
 * The people of the project: where each one should be according to the real state of the project, and how they
 * get there. It has the arrays multitud.js draws (like simulacion.js), one position per person.
 */
const VELOCIDAD = 2.3
const PASO = 4.6 // leg swing per unit walked
/** How long someone stays when they go to hand something over */
const ENTREGA_S = 2.6
const ALEGRIA = CLAVES_EMOCION.indexOf('alegria')

/** personas: [{ rol, nombre, color }]; plano: crearPlano(personas) */
export function crearEquipo(paleta, personas, { lugares, camino }) {
  const n = personas.length
  const equipo = {
    n,
    x: new Float32Array(n),
    z: new Float32Array(n),
    yaw: new Float32Array(n),
    escala: Float32Array.from({ length: n }, (_, i) => 1.12 + (i % 3) * 0.06),
    rapidez: new Float32Array(n),
    fase: new Float32Array(n),
    emocion: new Int8Array(n).fill(-1),
    mezcla: new Float32Array(n).fill(1),
    pelo: Uint8Array.from({ length: n }, (_, i) => (i === 3 ? 0 : 1)),
    color: personas.map((p) => paleta[p.color]),
  }
  const gente = personas.map((p, i) => ({ rol: p.rol, i, lugar: `cafe:${i}`, ruta: [], recados: [], espera: 0, dicho: '' }))
  let proyecto = null

  /** Where someone goes when they have nothing to hand over */
  function destino({ rol, i }) {
    const fase = proyecto?.fase
    const agente = proyecto?.agentes.find((a) => a.rol === rol)
    // The proposal is discussed at the table, all together
    if (proyecto?.agentes.some((a) => a.tipo === 'opinion')) return `mesa:${i}`
    if (agente?.estado === 'trabajando') return ['equipo', 'plan', 'evaluadores'].includes(agente.tipo) ? 'pizarron' : `puesto:${rol}`
    if (agente?.estado === 'bloqueado') return `puesto:${rol}`
    // Waiting for a decision, or celebrating: everybody at the table
    if (['por_responder', 'por_aprobar', 'por_entregar', 'entregando', 'publicando', 'terminado'].includes(fase)) return `mesa:${i}`
    return `cafe:${i}`
  }

  function ir(p, a) {
    if (p.lugar === a || !lugares[a]) return
    p.ruta = camino(p.lugar, a)
    p.lugar = a
  }

  function colocar(p) {
    const l = lugares[p.lugar]
    p.ruta = []
    equipo.x[p.i] = l.x
    equipo.z[p.i] = l.z
    equipo.yaw[p.i] = l.yaw
    equipo.rapidez[p.i] = 0
  }

  /** What changed on the board that someone tells someone else in person */
  function recados(antes, ahora) {
    for (const t of ahora.tareas) {
      const previa = antes.tareas.find((x) => x.id === t.id)
      if (!previa || previa.columna === t.columna) continue
      // QA, or the colleague who is giving an opinion on that card
      const quienRevisa = (p) => p.agentes.find((a) => a.tareaId === t.id && a.tipo === 'revision')?.rol ?? 'qa'
      const revisor = quienRevisa(t.columna === 'en_qa' ? ahora : antes)
      const de = t.columna === 'en_qa' ? t.rol : t.columna === 'con_cambios' && previa.columna === 'en_qa' ? revisor : null
      if (!de) continue
      const quien = gente.find((p) => p.rol === de)
      if (!quien || !lugares[`visita:${t.rol}`]) continue
      // If several come together (a reconnection), only the last ones are acted out
      quien.recados = [...quien.recados, { a: `visita:${de === t.rol ? revisor : t.rol}`, texto: de === t.rol ? `Te paso la #${t.numero}` : `La #${t.numero} tiene detalles` }].slice(-2)
    }
  }

  /** Whoever finished giving their opinion on the proposal says it at the table */
  function opiniones(antes, ahora) {
    for (const p of gente) {
      const opinaba = (v) => v.agentes.find((a) => a.rol === p.rol)?.tipo === 'opinion'
      if (!opinaba(antes) || opinaba(ahora)) continue
      const dicho = ahora.registro.filter((r) => r.rol === p.rol).at(-1)?.texto ?? ''
      if (/^Pidió/.test(dicho)) p.recados.push({ a: `mesa:${p.i}`, texto: 'Yo le cambiaría algo' })
      else if (/^Está de acuerdo/.test(dicho)) p.recados.push({ a: `mesa:${p.i}`, texto: 'A mí me gusta' })
    }
  }

  /** Asking arte for an image, and arte bringing it (after a failure the agent goes on "pensando") */
  function recadosDeArte(antes, ahora) {
    for (const a of ahora.agentes) {
      const previa = antes.agentes.find((x) => x.rol === a.rol)?.actividad
      if (a.rol === 'arte' || previa === a.actividad) continue
      const [de, recado] =
        a.actividad === 'imagen'
          ? [a.rol, { a: 'visita:arte', texto: '¿Me dibujas algo?' }]
          : previa === 'imagen' && a.actividad === 'leyendo'
            ? ['arte', { a: `visita:${a.rol}`, texto: 'Aquí está tu imagen' }]
            : []
      const quien = gente.find((p) => p.rol === de)
      if (quien && lugares[recado.a]) quien.recados = [...quien.recados, recado].slice(-2)
    }
  }

  return {
    ...equipo,
    gente,

    setProyecto(nuevo, { saltar = false } = {}) {
      const mismo = proyecto && nuevo && proyecto.id === nuevo.id
      if (mismo && !saltar) {
        recados(proyecto, nuevo)
        recadosDeArte(proyecto, nuevo)
        opiniones(proyecto, nuevo)
      }
      proyecto = nuevo
      equipo.emocion.fill(nuevo?.fase === 'terminado' ? ALEGRIA : -1)
      // Another project (or reduced motion): everyone is already in place
      if (!mismo || saltar) {
        for (const p of gente) {
          p.recados = []
          p.dicho = ''
          p.espera = 0
          p.lugar = destino(p)
          colocar(p)
        }
      }
    },

    paso(dt) {
      for (const p of gente) {
        const { i } = p
        if (p.espera > 0) {
          p.espera -= dt
          if (p.espera <= 0) p.dicho = ''
          continue
        }
        if (!p.ruta.length) {
          if (p.recados.length) ir(p, p.recados[0].a)
          else ir(p, destino(p))
        }
        let falta = VELOCIDAD * dt
        while (p.ruta.length && falta > 0) {
          const [x, z] = p.ruta[0]
          const dx = x - equipo.x[i]
          const dz = z - equipo.z[i]
          const d = Math.hypot(dx, dz)
          if (d > 0.01) girar(i, Math.atan2(dx, dz), dt)
          if (d > falta) {
            equipo.x[i] += (dx * falta) / d
            equipo.z[i] += (dz * falta) / d
            break
          }
          equipo.x[i] = x
          equipo.z[i] = z
          falta -= d
          p.ruta.shift()
        }
        const anda = p.ruta.length > 0
        equipo.rapidez[i] += ((anda ? VELOCIDAD : 0) - equipo.rapidez[i]) * Math.min(1, dt * 10)
        equipo.fase[i] += equipo.rapidez[i] * dt * PASO
        if (anda) continue
        girar(i, lugares[p.lugar].yaw, dt)
        if (p.recados.length && p.lugar === p.recados[0].a) {
          p.dicho = p.recados.shift().texto
          p.espera = ENTREGA_S
          equipo.rapidez[i] = 0
        }
      }
    },
  }

  function girar(i, objetivo, dt) {
    const falta = Math.atan2(Math.sin(objetivo - equipo.yaw[i]), Math.cos(objetivo - equipo.yaw[i]))
    equipo.yaw[i] += falta * Math.min(1, dt * 9)
  }
}
