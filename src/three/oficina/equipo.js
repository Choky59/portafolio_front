import { CLAVES_EMOCION } from '../pulso/emociones.js'

/**
 * The people of the project: where each one should be according to the real state of the project, and how they
 * get there. It has the arrays multitud.js draws (like simulacion.js), one position per person.
 */
const VELOCIDAD = 2.3
/** With nothing to do there is no hurry */
const VELOCIDAD_PASEO = 1.1
/** How long someone strolling stays at each place, in seconds: [min, max] */
const PAUSA_PASEO = [2.5, 8]
/** Closer than this, two people make room for each other */
const ESPACIO = 0.8
const PASO = 4.6 // leg swing per unit walked
/** How long someone stays when they go to hand something over */
const ENTREGA_S = 2.6
const ALEGRIA = CLAVES_EMOCION.indexOf('alegria')

/** personas: [{ rol, nombre, color }]; plano: crearPlano(personas) */
export function crearEquipo(paleta, personas, { lugares, camino, ocupado }) {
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
  const gente = personas.map((p, i) => ({ rol: p.rol, i, lugar: '', x: 0, z: 0, ladoX: 0, ladoZ: 0, ruta: [], recados: [], espera: 0, descanso: 0, dicho: '' }))
  const paseos = Object.keys(lugares).filter((l) => l.startsWith('paseo:'))
  let proyecto = null

  const tomado = (lugar, p) => gente.some((o) => o !== p && o.lugar === lugar)

  /** Their place at the table: the one they have, or the first one free */
  function enLaMesa(p) {
    if (p.lugar.startsWith('mesa:')) return p.lugar
    let k = 0
    while (tomado(`mesa:${k}`, p)) k++
    return `mesa:${k}`
  }

  /** Strolling: another free place, not too far; the one they have while they rest there */
  function enElPaseo(p) {
    if (p.lugar.startsWith('paseo:') && (p.ruta.length || p.descanso > 0)) return p.lugar
    const libres = paseos.filter((l) => l !== p.lugar && !tomado(l, p))
    const cerca = p.lugar.startsWith('paseo:') ? libres.sort((a, b) => lejos(p, a) - lejos(p, b)).slice(0, 5) : libres
    return cerca[Math.floor(Math.random() * cerca.length)] ?? p.lugar
  }
  const lejos = (p, l) => Math.hypot(lugares[l].x - p.x, lugares[l].z - p.z)

  const agenteDe = (p) => proyecto?.agentes.find((a) => a.rol === p.rol)
  const libre = (p) => !p.recados.length && !p.espera && (agenteDe(p)?.estado ?? 'libre') === 'libre'

  /** Where someone goes when they have nothing to hand over */
  function destino(p) {
    const agente = agenteDe(p)
    if (libre(p)) return enElPaseo(p)
    // The design is criticized at the table
    if (agente.tipo === 'opinion') return enLaMesa(p)
    if (['equipo', 'plan', 'evaluadores'].includes(agente.tipo)) return 'pizarron'
    return lugares[`puesto:${p.rol}`] ? `puesto:${p.rol}` : enLaMesa(p)
  }

  function ir(p, a) {
    if (p.lugar === a || !lugares[a]) return
    p.ruta = camino(p.x, p.z, lugares[a].x, lugares[a].z)
    p.lugar = a
    const [min, max] = PAUSA_PASEO
    p.descanso = a.startsWith('paseo:') ? min + Math.random() * (max - min) : 0
  }

  function colocar(p) {
    const l = lugares[p.lugar]
    p.ruta = []
    p.ladoX = p.ladoZ = 0
    p.x = equipo.x[p.i] = l.x
    p.z = equipo.z[p.i] = l.z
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
      if (/^Pidió/.test(dicho)) p.recados.push({ a: enLaMesa(p), texto: 'Yo le cambiaría algo' })
      else if (/^Está de acuerdo/.test(dicho)) p.recados.push({ a: enLaMesa(p), texto: 'A mí me gusta' })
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
          const a = destino(p)
          if (a === p.lugar) continue
          p.lugar = a
          p.descanso = Math.random() * PAUSA_PASEO[1]
          colocar(p)
        }
      }
    },

    paso(dt) {
      for (const p of gente) {
        const { i } = p
        if (p.espera > 0) {
          p.espera -= dt
          if (p.espera > 0) continue
          p.espera = 0
          p.dicho = ''
        }
        // Whoever was strolling leaves it as soon as there is something to do
        if (!p.ruta.length || p.lugar.startsWith('paseo:')) ir(p, p.recados[0]?.a ?? destino(p))
        const velocidad = p.lugar.startsWith('paseo:') ? VELOCIDAD_PASEO : VELOCIDAD
        let falta = velocidad * dt
        while (p.ruta.length && falta > 0) {
          const [x, z] = p.ruta[0]
          const dx = x - p.x
          const dz = z - p.z
          const d = Math.hypot(dx, dz)
          if (d > 0.01) girar(i, Math.atan2(dx, dz), dt)
          if (d > falta) {
            p.x += (dx * falta) / d
            p.z += (dz * falta) / d
            break
          }
          p.x = x
          p.z = z
          falta -= d
          p.ruta.shift()
        }
        const anda = p.ruta.length > 0
        equipo.rapidez[i] += ((anda ? velocidad : 0) - equipo.rapidez[i]) * Math.min(1, dt * 10)
        equipo.fase[i] += equipo.rapidez[i] * dt * PASO
        if (anda) continue
        p.descanso -= dt
        girar(i, haciaDonde(p), dt)
        if (p.recados.length && p.lugar === p.recados[0].a) {
          p.dicho = p.recados.shift().texto
          p.espera = ENTREGA_S
          equipo.rapidez[i] = 0
        }
      }
      hacerEspacio(dt)
    },
  }

  /** Resting next to someone who also rests: they look at each other */
  function haciaDonde(p) {
    if (p.lugar.startsWith('paseo:')) {
      const otro = gente.find((o) => o !== p && !o.ruta.length && o.lugar.startsWith('paseo:') && Math.hypot(o.x - p.x, o.z - p.z) < 2.3)
      if (otro) return Math.atan2(otro.x - p.x, otro.z - p.z)
    }
    return lugares[p.lugar].yaw
  }

  /** Nobody walks through anybody: whoever is strolling steps aside, and two who work share the way */
  function hacerEspacio(dt) {
    const suave = Math.min(1, dt * 6)
    for (const p of gente) {
      let sx = 0
      let sz = 0
      const paseando = p.lugar.startsWith('paseo:')
      for (const o of gente) {
        if (o === p || (!paseando && (o.lugar.startsWith('paseo:') || !p.ruta.length))) continue
        let dx = p.x - o.x
        let dz = p.z - o.z
        const d = Math.hypot(dx, dz)
        if (d >= ESPACIO) continue
        // Head on, each one goes to their own right
        dx += -Math.cos(equipo.yaw[p.i]) * 0.3
        dz += Math.sin(equipo.yaw[p.i]) * 0.3
        const largo = Math.hypot(dx, dz) || 1
        const empuje = (ESPACIO - d) * (paseando && !o.lugar.startsWith('paseo:') ? 1 : 0.6)
        sx += (dx / largo) * empuje
        sz += (dz / largo) * empuje
      }
      if (ocupado(p.x + sx, p.z + sz)) sx = sz = 0
      p.ladoX += (sx - p.ladoX) * suave
      p.ladoZ += (sz - p.ladoZ) * suave
      equipo.x[p.i] = p.x + p.ladoX
      equipo.z[p.i] = p.z + p.ladoZ
    }
  }

  function girar(i, objetivo, dt) {
    const falta = Math.atan2(Math.sin(objetivo - equipo.yaw[i]), Math.cos(objetivo - equipo.yaw[i]))
    equipo.yaw[i] += falta * Math.min(1, dt * 9)
  }
}
