/**
 * The floor plan: where everything is and how to walk between places. Ground units (a person is
 * ~1.2 tall); x to the right, z toward the camera.
 *
 *   4th      whiteboard              art
 *   1st      2nd       3rd        QA        ← desks, people stand behind them facing the camera
 *   -------------------- corridor --------------------
 *   PM desk      meeting table      coffee
 *   ~~~~~~~~~~ free floor: whoever has nothing to do strolls here ~~~~~~~~~~
 */
export const PIZARRON = { x: 0, z: -5.2, ancho: 6.4, alto: 2.5 }
export const MESA = { x: -0.6, z: 3.6, radio: 1.15 }
export const CAFE = { x: 6.3, z: 3.4 }

const FIJOS = {
  pm: { x: -6, z: 3.1 },
  qa: { x: 6, z: -1.5 },
  arte: { x: 5.5, z: -4.3 },
}
/** The specialists' places, from the center out */
const LIBRES = [
  { x: -2, z: -1.5 },
  { x: 2, z: -1.5 },
  { x: -6, z: -1.5 },
  { x: -5.5, z: -4.3 },
]
/** From the desk to whoever works at it, and to whoever visits */
const ATRAS = 0.85
const FRENTE = 0.95

/** Where to stroll: away from the desks, their visitors and the way between them. More than people, so there is always one to go to */
const PASEO = [
  [-7.4, 4.7], [-5.7, 5.5], [-3.9, 4.8], [-2.2, 5.7], [-0.4, 5.6], [1.4, 5.6], [2.9, 4.7], [4.4, 5.6], [6, 4.9], [7.6, 5.5],
  [2.3, 3], [3.8, 2.6], [5.6, 2.3], [7.2, 2.3], [-7.8, 2], [-3, 2.2],
]

const lugar = (x, z, yaw) => ({ x, z, yaw })

/** The office for these people: their desks and every place to be */
export function crearPlano(personas) {
  let libre = 0
  // The invited experts have no desk
  const escritorios = Object.fromEntries(personas.filter((p) => p.color !== 'experto').map((p) => [p.rol, FIJOS[p.rol] ?? LIBRES[libre++ % LIBRES.length]]))
  const lugares = {
    pizarron: lugar(0.2, -4, 2.6),
    ...Object.fromEntries(
      Object.entries(escritorios).flatMap(([rol, e]) => [
        [`puesto:${rol}`, lugar(e.x, e.z - ATRAS, 0)],
        // To hand something over: in front of the desk, or beside the project manager's (the table is in front)
        [`visita:${rol}`, rol === 'pm' ? lugar(e.x + 1.7, e.z, -1.6) : lugar(e.x - Math.sign(e.x) * 0.3, e.z + FRENTE, Math.PI)],
      ])
    ),
    // Seven places at the table; five more stand behind
    ...Object.fromEntries(
      [180, 0, 225, 315, 270, 135, 45, 202, 337, 247, 292, 157].map((grados, i) => {
        const a = (grados * Math.PI) / 180
        const x = MESA.x + Math.cos(a) * (MESA.radio + (i < 7 ? 0.65 : 1.55))
        const z = MESA.z + Math.sin(a) * (MESA.radio + (i < 7 ? 0.65 : 1.55))
        return [`mesa:${i}`, lugar(x, z, Math.atan2(MESA.x - x, MESA.z - z))]
      })
    ),
    ...Object.fromEntries(PASEO.map(([x, z], i) => [`paseo:${i}`, lugar(x, z, x * -0.07)])),
  }
  return { escritorios, lugares, ...crearCaminos(Object.values(escritorios)) }
}

const CELDA = 0.4
const X0 = -9.2
const Z0 = -5.6
const COLUMNAS = 47
const FILAS = 33
/** Half a person: how close to the furniture someone can walk */
const CUERPO = 0.3

/** How to walk around the furniture */
function crearCaminos(escritorios) {
  const cajas = [
    ...escritorios.map((e) => [e.x, e.z, 1.1, 0.43]),
    [CAFE.x, CAFE.z, 1.2, 0.35],
    [PIZARRON.x, PIZARRON.z, PIZARRON.ancho / 2, 0.1],
    [-7.6, -4.4, 0.45, 0.4],
    [7.6, -4.4, 0.45, 0.4],
  ]
  const ocupado = (x, z) =>
    Math.hypot(x - MESA.x, z - MESA.z) < MESA.radio + CUERPO || cajas.some(([cx, cz, mx, mz]) => Math.abs(x - cx) < mx + CUERPO && Math.abs(z - cz) < mz + CUERPO)

  const xDe = (c) => X0 + (c % COLUMNAS) * CELDA
  const zDe = (c) => Z0 + Math.floor(c / COLUMNAS) * CELDA
  const libres = Array.from({ length: COLUMNAS * FILAS }, (_, c) => !ocupado(xDe(c), zDe(c)))

  function despejado(ax, az, bx, bz) {
    const pasos = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1)
    for (let i = 1; i < pasos; i++) if (ocupado(ax + ((bx - ax) * i) / pasos, az + ((bz - az) * i) / pasos)) return false
    return true
  }

  function celdaCerca(x, z) {
    let mejor = 0
    let cerca = Infinity
    libres.forEach((si, c) => {
      const d = si ? Math.hypot(xDe(c) - x, zDe(c) - z) : Infinity
      if (d < cerca) [mejor, cerca] = [c, d]
    })
    return mejor
  }

  /** The points to walk from one place to another (A* on a grid, then only the corners) */
  function camino(ax, az, bx, bz) {
    if (despejado(ax, az, bx, bz)) return [[bx, bz]]
    const inicio = celdaCerca(ax, az)
    const fin = celdaCerca(bx, bz)
    const costo = new Map([[inicio, 0]])
    const previa = new Map()
    const abiertas = new Set([inicio])
    const falta = (c) => Math.hypot(xDe(c) - xDe(fin), zDe(c) - zDe(fin))
    while (abiertas.size) {
      let c = -1
      let menor = Infinity
      for (const k of abiertas) {
        const f = costo.get(k) + falta(k)
        if (f < menor) [c, menor] = [k, f]
      }
      if (c === fin) break
      abiertas.delete(c)
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const col = (c % COLUMNAS) + dx
          const fila = Math.floor(c / COLUMNAS) + dz
          const v = fila * COLUMNAS + col
          if ((!dx && !dz) || col < 0 || col >= COLUMNAS || fila < 0 || fila >= FILAS || !libres[v]) continue
          const nuevo = costo.get(c) + Math.hypot(dx, dz) * CELDA
          if (nuevo >= (costo.get(v) ?? Infinity)) continue
          costo.set(v, nuevo)
          previa.set(v, c)
          abiertas.add(v)
        }
      }
    }
    const puntos = [[bx, bz]]
    for (let c = fin; c !== undefined && c !== inicio; c = previa.get(c)) puntos.unshift([xDe(c), zDe(c)])
    const ruta = []
    let [x, z] = [ax, az]
    for (let i = 0; i < puntos.length; ) {
      let k = puntos.length - 1
      while (k > i && !despejado(x, z, ...puntos[k])) k--
      ;[x, z] = puntos[k]
      ruta.push(puntos[k])
      i = k + 1
    }
    return ruta
  }

  return { camino, ocupado }
}
