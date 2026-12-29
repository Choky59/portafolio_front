import { GRAFITO } from '../pulso/lapiz.js'
import { CAFE, MESA, PIZARRON } from './plano.js'
import { COLUMNAS } from '../../data/oficina.js'

/**
 * The furniture, drawn like the people: white with a soft toon shade and a thick black outline
 * (the same shape a bit bigger, back faces only). The whiteboard shows the real board.
 */
const CONTORNO = 0.045
const BLANCO = '#ffffff'

export function crearMuebles(THREE, paleta, personas, { escritorios }) {
  const color = Object.fromEntries(personas.map((p) => [p.rol, p.color]))
  const grupo = new THREE.Group()
  const negro = new THREE.MeshBasicMaterial({ color: GRAFITO, side: THREE.BackSide })
  const materiales = new Map()
  const pintura = (color) => {
    if (!materiales.has(color)) materiales.set(color, new THREE.MeshToonMaterial({ color }))
    return materiales.get(color)
  }

  function caja(destino, [ancho, alto, fondo], [x, y, z], color = BLANCO, inclinar = 0) {
    const pieza = new THREE.Group()
    const orilla = CONTORNO * 2
    pieza.add(
      new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), pintura(color)),
      new THREE.Mesh(new THREE.BoxGeometry(ancho + orilla, alto + orilla, fondo + orilla), negro)
    )
    pieza.position.set(x, y, z)
    pieza.rotation.x = inclinar
    destino.add(pieza)
    return pieza
  }

  function cilindro(destino, radio, alto, [x, y, z], color = BLANCO) {
    const pieza = new THREE.Group()
    pieza.add(
      new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, alto, 28), pintura(color)),
      new THREE.Mesh(new THREE.CylinderGeometry(radio + CONTORNO, radio + CONTORNO, alto + CONTORNO * 2, 28), negro)
    )
    pieza.position.set(x, y, z)
    destino.add(pieza)
    return pieza
  }

  // Standing desks: the figures have no sitting pose
  for (const [rol, { x, z }] of Object.entries(escritorios)) {
    const mueble = new THREE.Group()
    mueble.position.set(x, 0, z)
    caja(mueble, [2.2, 0.08, 0.85], [0, 0.62, 0])
    for (const lado of [-1, 1]) caja(mueble, [0.09, 0.56, 0.6], [lado * 0.95, 0.29, 0])
    // A laptop seen from behind, with the color of its owner
    caja(mueble, [0.62, 0.03, 0.4], [0, 0.69, -0.1])
    caja(mueble, [0.62, 0.4, 0.03], [0, 0.89, 0.14], paleta[color[rol]], 0.25)
    EXTRAS[color[rol]]?.({ mueble, caja, cilindro, paleta })
    grupo.add(mueble)
  }

  // Meeting table
  cilindro(grupo, MESA.radio, 0.08, [MESA.x, 0.6, MESA.z])
  cilindro(grupo, 0.12, 0.56, [MESA.x, 0.28, MESA.z])
  caja(grupo, [0.42, 0.02, 0.3], [MESA.x - 0.35, 0.67, MESA.z + 0.1])
  caja(grupo, [0.3, 0.02, 0.42], [MESA.x + 0.4, 0.67, MESA.z - 0.2])

  // Coffee corner
  const barra = new THREE.Group()
  barra.position.set(CAFE.x, 0, CAFE.z)
  caja(barra, [2.4, 0.7, 0.7], [0, 0.35, 0])
  caja(barra, [0.5, 0.62, 0.42], [-0.6, 1.03, 0], '#3b3b3b')
  caja(barra, [0.34, 0.06, 0.3], [-0.6, 0.8, 0.12], paleta.extremo)
  for (const x of [0.05, 0.3, 0.55]) cilindro(barra, 0.08, 0.16, [x, 0.8, 0.08])
  grupo.add(barra)

  // A plant at each end of the back wall
  for (const x of [-7.6, 7.6]) {
    cilindro(grupo, 0.3, 0.45, [x, 0.23, -4.4], '#d9a679')
    for (const [dx, dz, r] of [[0, 0, 0.42], [0.25, 0.1, 0.3], [-0.24, 0.05, 0.32]]) {
      const hoja = new THREE.Group()
      hoja.add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), pintura(paleta.qa)), new THREE.Mesh(new THREE.SphereGeometry(r + CONTORNO, 14, 10), negro))
      hoja.position.set(x + dx, 0.85 + r * 0.6, -4.4 + dz)
      grupo.add(hoja)
    }
  }

  // The whiteboard, with the real cards
  const { ancho, alto } = PIZARRON
  const lienzo = document.createElement('canvas')
  lienzo.width = 1024
  lienzo.height = Math.round((1024 * alto) / ancho)
  const textura = new THREE.CanvasTexture(lienzo)
  textura.colorSpace = THREE.SRGBColorSpace
  textura.anisotropy = 4
  const Y = 1.15 + alto / 2
  caja(grupo, [ancho, alto, 0.08], [PIZARRON.x, Y, PIZARRON.z])
  const cara = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshBasicMaterial({ map: textura }))
  cara.position.set(PIZARRON.x, Y, PIZARRON.z + 0.05)
  grupo.add(cara)
  for (const lado of [-1, 1]) caja(grupo, [0.1, 1.15, 0.1], [PIZARRON.x + lado * (ancho / 2 - 0.4), 0.57, PIZARRON.z])

  function dibujarPizarron(tareas) {
    const g = lienzo.getContext('2d')
    const { width: W, height: H } = lienzo
    const col = W / COLUMNAS.length
    g.fillStyle = '#fffdf7'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = GRAFITO
    g.fillStyle = GRAFITO
    g.lineWidth = 5
    g.textAlign = 'center'
    g.font = '700 27px "Bricolage Grotesque", system-ui, sans-serif'
    COLUMNAS.forEach((c, i) => {
      g.fillText(c.nombre, col * (i + 0.5), 44)
      if (i) {
        g.beginPath()
        g.moveTo(col * i, 20)
        g.lineTo(col * i + 3, H - 20)
        g.stroke()
      }
    })
    g.beginPath()
    g.moveTo(16, 64)
    g.lineTo(W - 16, 61)
    g.stroke()
    // Sticky notes, two per row; the rest don't fit and are only on the board below
    const LADO = 72
    COLUMNAS.forEach((c, i) => {
      tareas
        .filter((t) => t.columna === c.clave)
        .slice(-6)
        .forEach((t, k) => {
          const x = col * i + 22 + (k % 2) * (LADO + 14)
          const y = 82 + Math.floor(k / 2) * (LADO + 14)
          g.save()
          g.translate(x + LADO / 2, y + LADO / 2)
          g.rotate((((t.numero * 37) % 9) - 4) * 0.015)
          g.fillStyle = paleta[color[t.rol]] ?? BLANCO
          g.fillRect(-LADO / 2, -LADO / 2, LADO, LADO)
          g.lineWidth = 4
          g.strokeRect(-LADO / 2, -LADO / 2, LADO, LADO)
          g.fillStyle = GRAFITO
          g.font = '800 34px "Bricolage Grotesque", system-ui, sans-serif'
          g.fillText(t.bloqueada ? '!' : t.numero, 0, 12)
          g.restore()
        })
    })
    textura.needsUpdate = true
  }

  return { grupo, dibujarPizarron }
}

/** What makes each desk its owner's */
const EXTRAS = {
  1({ mueble, caja, cilindro, paleta }) {
    const bote = cilindro(mueble, 0.09, 0.2, [0.75, 0.78, 0.1])
    ;[paleta[1], paleta.pm, paleta[2]].forEach((color, i) => caja(bote, [0.03, 0.26, 0.03], [(i - 1) * 0.06, 0.16, 0], color))
    caja(mueble, [0.4, 0.02, 0.5], [-0.72, 0.68, 0])
  },
  2({ mueble, caja, paleta }) {
    for (const y of [0.76, 0.93, 1.1]) caja(mueble, [0.42, 0.13, 0.4], [-0.78, y, 0], y === 0.93 ? paleta[2] : BLANCO)
  },
  3({ mueble, caja, paleta }) {
    // A phone and a tablet, to try every size
    caja(mueble, [0.16, 0.3, 0.03], [0.6, 0.82, 0.15], paleta[3], 0.2)
    caja(mueble, [0.34, 0.44, 0.03], [0.9, 0.89, 0.12], BLANCO, 0.2)
  },
  4({ mueble, caja, paleta }) {
    // Books, standing
    ;[paleta[4], BLANCO, paleta.pm, paleta[4]].forEach((c, i) => caja(mueble, [0.1, 0.34 - (i % 2) * 0.06, 0.28], [0.62 + i * 0.14, 0.83, 0], c))
  },
  qa({ mueble, caja, cilindro, paleta }) {
    // Test bench: a tray with what passed and the magnifying glass
    caja(mueble, [0.5, 0.12, 0.4], [0.75, 0.73, 0], paleta.qa)
    const lupa = cilindro(mueble, 0.15, 0.04, [-0.75, 0.69, 0.05], '#dff1ff')
    caja(lupa, [0.05, 0.04, 0.26], [0, 0, 0.27], '#3b3b3b')
  },
  arte({ mueble, caja, cilindro, paleta }) {
    // A drawing on its easel, and the paint
    const cuadro = caja(mueble, [0.6, 0.72, 0.04], [0.7, 1.1, 0.05], BLANCO, -0.12)
    for (const [x, y, color] of [[-0.12, 0.1, paleta.pm], [0.12, 0.02, paleta[2]], [-0.02, -0.18, paleta[3]]]) caja(cuadro, [0.16, 0.14, 0.02], [x, y, 0.04], color)
    ;[paleta.arte, paleta.pm, paleta.qa].forEach((color, i) => cilindro(mueble, 0.08, 0.14, [-0.85 + i * 0.22, 0.74, 0.1], color))
  },
  pm({ mueble, caja, cilindro }) {
    for (const [i, y] of [0.68, 0.71, 0.74].entries()) caja(mueble, [0.4, 0.02, 0.5], [0.72 + i * 0.02, y, 0])
    cilindro(mueble, 0.08, 0.16, [-0.75, 0.75, 0.1])
  },
}
