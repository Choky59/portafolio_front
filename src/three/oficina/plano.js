/**
 * The floor plan: where everything is and how to walk between places. Ground units (a person is
 * ~1.2 tall); x to the right, z toward the camera.
 *
 *   4th      whiteboard              art
 *   1st      2nd       3rd        QA        ← desks, people stand behind them facing the camera
 *   ----------- corridor (z = PASILLO) -----------
 *   PM desk      meeting table      coffee
 */
export const PASILLO = 0.7
export const PIZARRON = { x: 0, z: -5.2, ancho: 6.4, alto: 2.5 }
export const MESA = { x: -0.6, z: 3.6, radio: 1.15 }
export const CAFE = { x: 6.3, z: 3.4 }

/** `lado`: x of the gap used to get behind the desk (null: straight from the corridor). `fila`: 2 is behind the first */
const FIJOS = {
  pm: { x: -6, z: 3.1, lado: null, fila: 1 },
  qa: { x: 6, z: -1.5, lado: 4, fila: 1 },
  arte: { x: 5.5, z: -4.3, lado: 4, fila: 2 },
}
/** The specialists' places, from the center out */
const LIBRES = [
  { x: -2, z: -1.5, lado: 0, fila: 1 },
  { x: 2, z: -1.5, lado: 0, fila: 1 },
  { x: -6, z: -1.5, lado: -4, fila: 1 },
  { x: -5.5, z: -4.3, lado: -4, fila: 2 },
]
/** From the desk to whoever works at it */
const ATRAS = 0.85

const lugar = (x, z, yaw, via = []) => ({ x, z, yaw, via })

/** The office for these people: their desks and every place to be. `via`: the points between the corridor and the place */
export function crearPlano(personas) {
  let libre = 0
  const escritorios = Object.fromEntries(personas.filter((p) => p.color !== 'experto').map((p) => [p.rol, FIJOS[p.rol] ?? LIBRES[libre++ % LIBRES.length]]))
  const lugares = {
    pizarron: lugar(0.2, -4, 2.6, [[0, PASILLO]]),
    ...Object.fromEntries(
      Object.entries(escritorios).flatMap(([rol, e]) => {
        const z = e.z - ATRAS
        return [
          [`puesto:${rol}`, lugar(e.x, z, 0, e.lado === null ? [[e.x, PASILLO]] : [[e.lado, PASILLO], [e.lado, z]])],
          // In front of the desk, to hand something over
          // (the second row, around the desk that is in front)
          [`visita:${rol}`, e.fila === 2 ? lugar(e.x - Math.sign(e.x) * 0.7, e.z + 0.95, Math.PI, [[e.lado, PASILLO], [e.lado, e.z + 0.95]]) : e.lado === null ? lugar(e.x + 1.7, e.z, -1.6, [[e.x + 1.7, PASILLO]]) : lugar(e.x - 0.3, e.z + 0.95, Math.PI, [[e.x - 0.3, PASILLO]])],
        ]
      })
    ),
    // Twelve places at the table and at the coffee, one per person: the last five stand behind
    ...Object.fromEntries(
      [180, 225, 270, 315, 360, 135, 45, 202, 247, 292, 337, 157].map((grados, i) => {
        const a = (grados * Math.PI) / 180
        const x = MESA.x + Math.cos(a) * (MESA.radio + (i < 7 ? 0.65 : 1.55))
        const z = MESA.z + Math.sin(a) * (MESA.radio + (i < 7 ? 0.65 : 1.55))
        return [`mesa:${i}`, lugar(x, z, Math.atan2(MESA.x - x, MESA.z - z), [[x, PASILLO]])]
      })
    ),
    ...Object.fromEntries(
      [[3.1, 2.3, 1], [4.5, 1.7, 0.4], [5.9, 2.1, -0.2], [7.3, 1.8, -0.6], [3.7, 4.2, 1.4], [1.7, 1.9, 1.1], [0.4, 1.6, 0.9], [8.2, 2.6, -1], [-0.9, 1.4, 0.8], [6.7, 1.3, -0.3], [5.2, 1.2, 0.1], [2.4, 1.2, 0.8]].map(([x, z, yaw], i) => [
        `cafe:${i}`,
        lugar(x, z, yaw, i === 4 ? [[2.2, PASILLO], [2.2, 4.2]] : [[x, PASILLO]]),
      ])
    ),
  }

  /** The points to walk from one place to another, through the corridor */
  function camino(de, a) {
    if (de === a) return []
    const salida = [...lugares[de].via].reverse()
    return [...salida, ...lugares[a].via, [lugares[a].x, lugares[a].z]]
  }
  return { escritorios, lugares, camino }
}
