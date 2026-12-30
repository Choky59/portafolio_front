import { crearMultitud } from '../pulso/multitud.js'
import { texturaPapel } from '../pulso/lapiz.js'
import { crearCapa } from '../oficina/capa.js'
import { crearEquipo } from '../oficina/equipo.js'
import { crearMuebles } from '../oficina/muebles.js'
import { crearPlano } from '../oficina/plano.js'
import { EQUIPO_EJEMPLO } from '../../data/oficina.js'

/**
 * "Oficina de agentes": the people of a project, in an office drawn in pencil like Proyecto #2.
 * What they do comes from the project's real state: they work at their desk, walk to QA to hand a
 * card over, criticize the design at the table and stroll around when they have nothing to do.
 *
 * The team is fixed when the scene is created: with other people, create it again.
 *
 * params = {
 *   proyecto,            a project of the server's view (protocolo.ts), or null: an empty day
 *   elegido,             role whose tag is highlighted (its details are open), or null
 *   onElegir(rol)        click on a person or their tag
 * }
 */
const ELEVACION = (38 * Math.PI) / 180
/** What has to fit in the view: half the office's width, its depth and its center */
const MEDIO_ANCHO = 9.1
const MEDIO_ALTO = 5.7
const CENTRO = { y: 0.7, z: 0.1 }

export default function crearOficina() {
  let THREE, camera, canvas, equipo, multitud, muebles, capa
  let params = {}
  let ancho = 1
  let alto = 1
  let reducido = false
  let pizarron = ''
  const quitar = []

  function aplicar() {
    const proyecto = params.proyecto ?? null
    equipo.setProyecto(proyecto, { saltar: reducido })
    const tareas = proyecto?.tareas ?? []
    const firma = tareas.map((t) => `${t.numero}${t.columna}${!!t.bloqueada}`).join('|')
    if (firma !== pizarron) muebles.dibujarPizarron(tareas)
    pizarron = firma
  }

  function encuadrar() {
    const tan = Math.tan(((camera.fov / 2) * Math.PI) / 180)
    const d = Math.max(MEDIO_ALTO / tan, MEDIO_ANCHO / (tan * camera.aspect))
    camera.position.set(0, CENTRO.y + Math.sin(ELEVACION) * d, CENTRO.z + Math.cos(ELEVACION) * d)
    camera.lookAt(0, CENTRO.y, CENTRO.z)
    camera.updateMatrixWorld()
  }

  return {
    tiempoEstatico: 0,

    setup(ctx) {
      ;({ THREE, camera, canvas } = ctx)
      params = ctx.params ?? {}
      reducido = ctx.reducedMotion
      const { scene, paleta } = ctx

      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8d8, 1.6))
      const sol = new THREE.DirectionalLight(0xffffff, 1.6)
      sol.position.set(-6, 12, 5)
      scene.add(sol)

      const papel = texturaPapel(THREE)
      papel.repeat.set(40, 40)
      scene.add(new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: papel })))

      const personas = params.proyecto?.agentes ?? EQUIPO_EJEMPLO
      const plano = crearPlano(personas)
      muebles = crearMuebles(THREE, paleta, personas, plano)
      scene.add(muebles.grupo)
      muebles.dibujarPizarron([])

      equipo = crearEquipo(paleta, personas, plano)
      aplicar()
      multitud = crearMultitud(THREE, equipo, paleta)
      scene.add(multitud.grupo)
      capa = crearCapa(THREE, canvas.parentElement, personas, (rol) => params.onElegir?.(rol))

      camera.fov = 26
      camera.near = 0.5
      camera.far = 200
      camera.updateProjectionMatrix()
      encuadrar()

      canvas.style.touchAction = 'pan-y'
      const quien = (e) => {
        const rect = canvas.getBoundingClientRect()
        const v = new THREE.Vector3()
        let mejor = null
        let cerca = 34
        for (const { rol, i } of equipo.gente) {
          v.set(equipo.x[i], 0.7, equipo.z[i]).project(camera)
          const d = Math.hypot(((v.x + 1) / 2) * rect.width - (e.clientX - rect.left), ((1 - v.y) / 2) * rect.height - (e.clientY - rect.top))
          if (d < cerca) [mejor, cerca] = [rol, d]
        }
        return mejor
      }
      const clic = (e) => {
        const rol = quien(e)
        if (rol) params.onElegir?.(rol)
      }
      const mover = (e) => (canvas.style.cursor = quien(e) ? 'pointer' : 'default')
      canvas.addEventListener('click', clic)
      canvas.addEventListener('pointermove', mover)
      quitar.push(() => {
        canvas.removeEventListener('click', clic)
        canvas.removeEventListener('pointermove', mover)
      })
    },

    setParams(next) {
      const antes = params.proyecto
      params = next ?? {}
      if (equipo && params.proyecto !== antes) aplicar()
    },

    resize(w, h) {
      ancho = w
      alto = h
      encuadrar()
    },

    update(dt, t) {
      if (!reducido && dt > 0) equipo.paso(dt)
      multitud.actualizar(t, reducido)
      capa.actualizar(camera, ancho, alto, equipo, multitud.alturaCabeza, params.proyecto, params.elegido)
    },

    dispose() {
      quitar.forEach((f) => f())
      capa?.dispose()
    },
  }
}
