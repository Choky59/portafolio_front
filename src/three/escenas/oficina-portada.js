import { crearMultitud } from '../pulso/multitud.js'
import { texturaPapel } from '../pulso/lapiz.js'
import { acercar } from '../piezas.js'
import { crearEquipo } from '../oficina/equipo.js'
import { crearMuebles } from '../oficina/muebles.js'
import { crearPlano } from '../oficina/plano.js'
import { EQUIPO_EJEMPLO } from '../../data/oficina.js'

/** Cover for Proyecto #4 (card and header): the office on a busy day that repeats. No HTML nor clicks. */

const TAREAS = ['disenador', 'backend', 'frontend', 'backend', 'frontend', 'disenador'].map((rol, i) => ({ id: String(i), numero: i + 1, rol, bloqueada: false }))
const COLUMNAS = ['por_hacer', 'en_curso', 'en_qa', 'listo']
const CADA_S = 7

/** The day at step n: every card moves on at its own pace */
function dia(n) {
  return {
    id: 'portada',
    fase: 'trabajando',
    tareas: TAREAS.map((t, i) => ({ ...t, columna: COLUMNAS[(n + i) % COLUMNAS.length] })),
    agentes: EQUIPO_EJEMPLO.map((p, i) => ({ ...p, tipo: 'tarea', estado: (n + i) % 3 ? 'trabajando' : 'libre' })),
  }
}

export default function crearPortadaOficina() {
  let equipo, multitud, muebles, grupo
  let reducido = false
  let falta = CADA_S
  let n = 1
  let inclinacion = 0

  return {
    tiempoEstatico: 1,

    setup({ THREE, scene, camera, paleta, reducedMotion }) {
      reducido = reducedMotion
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8d8, 1.6))
      const sol = new THREE.DirectionalLight(0xffffff, 1.6)
      sol.position.set(-6, 12, 5)
      scene.add(sol)
      const papel = texturaPapel(THREE)
      papel.repeat.set(6, 6)
      grupo = new THREE.Group()
      scene.add(grupo)
      grupo.add(new THREE.Mesh(new THREE.CircleGeometry(16, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: papel })))
      const plano = crearPlano(EQUIPO_EJEMPLO)
      muebles = crearMuebles(THREE, paleta, EQUIPO_EJEMPLO, plano)
      equipo = crearEquipo(paleta, EQUIPO_EJEMPLO, plano)
      equipo.setProyecto(dia(n))
      muebles.dibujarPizarron(dia(n).tareas)
      multitud = crearMultitud(THREE, equipo, paleta)
      grupo.add(muebles.grupo, multitud.grupo)
      camera.position.set(0, 11, 14.5)
      camera.lookAt(0, 0.6, -0.4)
    },

    update(dt, t, input) {
      inclinacion = acercar(inclinacion, input.x * 0.2, dt || 1, 3)
      grupo.rotation.y = inclinacion
      if (dt > 0 && !reducido) {
        falta -= dt
        if (falta <= 0) {
          falta = CADA_S
          n++
          equipo.setProyecto(dia(n))
          muebles.dibujarPizarron(dia(n).tareas)
        }
        equipo.paso(dt)
      }
      multitud.actualizar(t, reducido)
    },
  }
}
