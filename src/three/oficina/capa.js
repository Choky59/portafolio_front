import { queHace } from '../../data/oficina.js'

/**
 * HTML over the canvas: one tag per person with their job and what they are doing (or what they are
 * saying, when they hand something over). Buttons, so the keyboard and screen readers get them.
 * Styles: components/oficina/EscenaOficina.vue.
 */
export function crearCapa(THREE, contenedor, personas, alElegir) {
  const capa = document.createElement('div')
  capa.className = 'oficina-capa'
  contenedor.appendChild(capa)
  const v = new THREE.Vector3()
  const etiquetas = personas.map((r) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'oficina-tag'
    el.style.setProperty('--rol', `var(--rol-${r.color})`)
    const nombre = document.createElement('strong')
    nombre.textContent = r.nombre
    const linea = document.createElement('span')
    el.append(nombre, linea)
    el.addEventListener('click', () => alElegir(r.rol))
    capa.appendChild(el)
    return { el, linea, clave: '', medio: 0 }
  })

  return {
    actualizar(camera, ancho, alto, equipo, alturaCabeza, proyecto, elegido) {
      equipo.gente.forEach((p, i) => {
        const e = etiquetas[i]
        const agente = proyecto?.agentes.find((a) => a.rol === p.rol)
        const texto = p.dicho || (agente && agente.estado !== 'libre' ? queHace(agente) : '')
        const clave = `${texto}|${agente?.estado}|${!!p.dicho}|${elegido === p.rol}`
        if (clave !== e.clave) {
          e.clave = clave
          e.linea.textContent = texto
          e.el.setAttribute('aria-label', `${personas[i].nombre}: ${agente ? queHace(agente) : 'Libre'}`)
          e.el.setAttribute('aria-pressed', String(elegido === p.rol))
          e.el.dataset.estado = agente?.estado ?? 'libre'
          e.el.classList.toggle('oficina-tag--habla', !!p.dicho)
          e.medio = e.el.offsetWidth / 2 + 4
        }
        v.set(equipo.x[i], (alturaCabeza + 0.32) * equipo.escala[i], equipo.z[i]).project(camera)
        // Whole, even over someone at the edge
        const x = Math.max(e.medio, Math.min(ancho - e.medio, ((v.x + 1) / 2) * ancho))
        const y = ((1 - v.y) / 2) * alto
        e.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
        // Whoever speaks goes on top, then whoever works, then whoever is closer to the camera
        e.el.style.zIndex = String(Math.round(equipo.z[i] * 10) + 100 + (p.dicho ? 400 : agente && agente.estado !== 'libre' ? 200 : 0))
      })
    },
    dispose() {
      capa.remove()
    },
  }
}
