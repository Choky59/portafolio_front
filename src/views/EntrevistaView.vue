<script setup>
/**
 * Copiloto de entrevistas: one of the phones above the monitor, inside one sala (the PC where
 * interviewer/escuchar.py runs, see /admin/entrevista).
 *   ?p=0  (default) Claude's answer, written with the user's Claude subscription on the PC: the whole
 *         answer, no length limit; ↓ / ↑ (on the phone, or on the PC through escuchar.py) turn the page
 *   ?p=1  what to say, big
 *   ?p=2  the code of a coding exercise, the example to say right after screen 1 (a real one
 *         from a project, or an illustrative scenario when none fits) and what is being heard
 *   ?p=3  actions: screenshot of the PC solved by the AI, answer now, another answer, clear
 * Talks to the backend's Socket.IO namespace /entrevista (see portafolio_back/src/entrevista),
 * entered with the admin session.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../composables/useSession'
import {
  conectarEntrevista,
  enPantallaCompleta,
  pedirPantallaCompleta,
  puedePantallaCompleta,
  salirPantallaCompleta,
} from '../composables/useEntrevista'

const LETRA_KEY = 'entrevista:letra'

const route = useRoute()
const router = useRouter()
const { token, cerrar } = useSession()
// 0 = Claude's answer, 1 = what to say, 2 = code and example, 3 = actions
const pantalla = computed(() => (['1', '2', '3'].includes(String(route.query.p)) ? String(route.query.p) : '0'))
const salaId = computed(() => String(route.params.sala || ''))
const salaNombre = ref('')
// The sala's current interview (a PC can have many; each answer is saved in this one)
const entrevista = ref(null)

const conectado = ref(false)
const oidos = ref(0)
const modelo = ref('')

const frases = ref([])
const parcial = ref('')
const pregunta = ref('')
const respuesta = ref(null)
const proyecto = ref(null)
const ms = ref(null)
const pensando = ref(false)
const error = ref('')
// Screen 0: Claude's answer { id, pregunta, texto, listo, ms }, and who answers ("claude" | "openai")
const claude = ref(null)
const motor = ref('')
let pendiente = null

const letra = ref(Number(localStorage.getItem(LETRA_KEY)) || 1)
watch(letra, (v) => localStorage.setItem(LETRA_KEY, String(v)))

let socket = null

function conectar() {
  socket?.disconnect()
  socket = conectarEntrevista(token.value)

  socket.on('connect', () => {
    conectado.value = true
    error.value = ''
    // Also after a reconnection: enter the sala again
    socket.emit('sala:entrar', salaId.value)
  })
  socket.on('disconnect', () => (conectado.value = false))
  socket.on('connect_error', async (e) => {
    conectado.value = false
    if (e.message === 'sesion') {
      await cerrar()
      router.replace({ name: 'login', query: { redirect: route.fullPath } })
    } else {
      error.value = 'Sin conexión con el servidor del copiloto'
    }
  })
  socket.on('salas', (l) => {
    const s = l.find((x) => x.id === salaId.value)
    if (s) salaNombre.value = s.nombre
  })

  socket.on('captura', (c) => (captura.value = c))
  socket.on('captura:opciones', ({ preguntas }) => (opcionesCaptura.value = preguntas ?? []))
  // "Expand answer": each part goes on screen 2, after the answer (it streams in like the answer)
  socket.on('respuesta:extra', ({ id, i, texto }) => {
    if (id !== respuestaId.value) return
    const l = [...extra.value]
    l[i] = texto
    extra.value = l
  })
  socket.on('respuesta:extra-estado', ({ pensando: si }) => (ampliando.value = si))
  socket.on('captura:estado', ({ capturando: c }) => (capturando.value = c))
  socket.on('estado', (e) => {
    if (e.captura !== undefined) captura.value = e.captura
    opcionesCaptura.value = e.opcionesCaptura ?? []
    if (e.sala) salaNombre.value = e.sala.nombre
    entrevista.value = e.entrevista ?? null
    frases.value = e.frases
    oidos.value = e.oidos
    modelo.value = e.modelo
    motor.value = e.motor ?? ''
    if (e.claude !== undefined) claude.value = e.claude
    mostrar(e.actual)
    if (!e.actual) {
      pregunta.value = ''
      respuesta.value = null
      proyecto.value = null
      respuestaId.value = null
      extra.value = []
    }
    pensando.value = false
  })
  socket.on('oidos', (n) => (oidos.value = n))
  socket.on('entrevista', (e) => (entrevista.value = e))
  socket.on('oido:parcial', (t) => (parcial.value = t))
  socket.on('oido:frase', (f) => {
    frases.value = f
    parcial.value = ''
  })
  // Screen 3 of any phone in the room turns the sample text on or off on all of them
  // The PC running escuchar.py: its → / ← keys move this phone one screen forward or back
  socket.on('pantalla:paso', ({ paso }) => moverPantalla(paso))
  // Its ↓ / ↑ keys: screen 0 turns one page down or up
  socket.on('pantalla:pagina', ({ paso }) => moverPagina(paso))
  socket.on('claude:parcial', (c) => {
    claude.value = c
    calibrando.value = false
  })
  socket.on('claude:fin', (c) => {
    claude.value = c
    pensando.value = false
    frases.value = []
  })
  socket.on('pantalla:calibrar', ({ activo }) => {
    calibrando.value = !!activo
    if (activo) {
      pregunta.value = 'Texto de calibración: ajusta A− / A+ hasta que todos los teléfonos tengan las mismas palabras por renglón'
      respuesta.value = { texto: TEXTO_CALIBRACION, ejemplo: null, palabrasClave: [] }
      extra.value = []
      ms.value = null
    } else if (respuesta.value?.texto === TEXTO_CALIBRACION) {
      respuesta.value = null
      pregunta.value = ''
    }
  })
  socket.on('respuesta:inicio', ({ id, pregunta: p }) => {
    pendiente = { id, pregunta: p }
    pensando.value = true
    error.value = ''
  })
  socket.on('respuesta:parcial', ({ id, respuesta: r }) => {
    if (pendiente?.id !== id) return
    // The new answer replaces the old one as soon as it starts arriving
    pregunta.value = pendiente.pregunta
    respuesta.value = r
    calibrando.value = false
    proyecto.value = null
    ms.value = null
    if (respuestaId.value !== id) extra.value = []
    respuestaId.value = id
  })
  socket.on('respuesta:fin', (a) => {
    mostrar(a)
    pensando.value = false
    if (pantalla.value !== '2') frases.value = []
  })
  socket.on('respuesta:nada', ({ id }) => {
    if (pendiente?.id === id) pensando.value = false
  })
  socket.on('respuesta:error', ({ mensaje }) => {
    pensando.value = false
    error.value = mensaje
  })
}

function mostrar(a) {
  if (!a) return
  pregunta.value = a.pregunta
  respuesta.value = a.respuesta
  proyecto.value = a.proyecto
  ms.value = a.ms
  if (respuestaId.value !== a.id) extra.value = a.extra ?? []
  respuestaId.value = a.id
}

function cambiarPantalla(p) {
  router.replace({ query: { ...route.query, p } })
}
// Keyboard or presenter clicker: → (or Page Down) goes to the next screen, ← (or Page Up) to the previous one
function teclaPantalla(ev) {
  if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.target?.closest?.('input, textarea, select, [contenteditable]')) return
  const pagina = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0
  if (pagina) {
    ev.preventDefault()
    moverPagina(pagina)
    return
  }
  const paso = ev.key === 'ArrowRight' || ev.key === 'PageDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'PageUp' ? -1 : 0
  if (!paso) return
  ev.preventDefault()
  moverPantalla(paso)
}
function moverPantalla(paso) {
  const siguiente = Math.min(3, Math.max(0, Number(pantalla.value) + (paso > 0 ? 1 : -1)))
  if (String(siguiente) !== pantalla.value) cambiarPantalla(String(siguiente))
}
onMounted(() => window.addEventListener('keydown', teclaPantalla))
onBeforeUnmount(() => window.removeEventListener('keydown', teclaPantalla))

const forzar = () => {
  error.value = ''
  socket?.emit('respuesta:forzar')
}
// The PC's screen, solved by the AI (escuchar.py takes it)
const captura = ref(null)
const capturando = ref(false)
const capturaGrande = ref(false)
function capturar() {
  error.value = ''
  capturando.value = true
  socket?.timeout(8000).emit('captura:pedir', {}, (err, r) => {
    if (err || !r?.ok) {
      capturando.value = false
      error.value = r?.error === 'sin-oido' ? 'escuchar.py no está conectado en esta PC' : 'No se pudo pedir la captura'
    }
  })
}
const otra = () => socket?.emit('respuesta:otra')
// A screenshot with several questions: pick which one to answer (-1: all)
const opcionesCaptura = ref([])
const elegirCaptura = (i) => {
  error.value = ''
  socket?.emit('captura:elegir', { i })
}
// "Expand answer": the answer goes on, on screen 2; it can be pressed again and again
const respuestaId = ref(null)
const extra = ref([])
const ampliando = ref(false)
const ampliar = () => {
  error.value = ''
  ampliando.value = true
  socket?.emit('respuesta:expandir')
}
const oracionesDe = (t) => (t ?? '').split(/(?<=[.!?])\s+/).filter(Boolean)
const limpiar = () => socket?.emit('pregunta:limpiar')
// Calibration: the same long sample answer on every phone (screens 1 and 2), shown at the exact A−/A+ size
const TEXTO_CALIBRACION =
  "Hi, I'm Jorge. I'm a software engineer from Hermosillo, Mexico, with eight years of experience building mobile and backend systems end to end. My background is in mechatronics, so I'm comfortable connecting apps with real devices and production data. I've built React Native apps with TypeScript backends, and I've shipped mobile releases on the App Store and Google Play. Most recently, I launched a multiplayer racing game on Google Play. I built the mobile app and the backend, with an authoritative server, automated tests, and safe Docker deployments. I also used telemetry to debug mobile network and Android WebView issues in production. This role caught my attention because you want one engineer to own mobile, backend, and AI-assisted workflows without losing quality. I'd love to bring that experience to your team."
const calibrando = ref(false)
const calibrar = () => socket?.emit('pantalla:calibrar', { activo: !calibrando.value })

// Keep the screen on (only in a secure context: https or localhost)
const sinWakeLock = ref(false)
let candado = null
async function mantenerEncendida() {
  if (!('wakeLock' in navigator)) {
    sinWakeLock.value = true
    return
  }
  try {
    candado = await navigator.wakeLock.request('screen')
  } catch {
    sinWakeLock.value = true
  }
}
const alVolver = () => document.visibilityState === 'visible' && mantenerEncendida()

// Full screen: it comes on from the panel's card; this button brings it back if it went away
const conPantallaCompleta = puedePantallaCompleta()
const completa = ref(enPantallaCompleta())
const alCambiarCompleta = () => (completa.value = enPantallaCompleta())
const alternarCompleta = () => (completa.value ? salirPantallaCompleta() : pedirPantallaCompleta())

onMounted(() => {
  conectar()
  mantenerEncendida()
  document.addEventListener('visibilitychange', alVolver)
  document.addEventListener('fullscreenchange', alCambiarCompleta)
  document.addEventListener('webkitfullscreenchange', alCambiarCompleta)
})
onBeforeUnmount(() => {
  socket?.disconnect()
  candado?.release().catch(() => {})
  document.removeEventListener('visibilitychange', alVolver)
  document.removeEventListener('fullscreenchange', alCambiarCompleta)
  document.removeEventListener('webkitfullscreenchange', alCambiarCompleta)
  // Back in the panel: with the browser's bars again
  salirPantallaCompleta()
})

const escuchado = computed(() => [...frases.value, parcial.value].filter(Boolean).join(' '))
const ejemplo = computed(() => respuesta.value?.ejemplo ?? null)
// No real experience fits: a practical scenario to make the point (never said as something done)
const ilustrativo = computed(() => ejemplo.value?.proyecto === 'illustrative')
const oracionesEjemplo = computed(() => (ejemplo.value?.frase ?? '').split(/(?<=[.!?])\s+/).filter(Boolean))
// The answer split in sentences: they alternate white / light gray, so you see where each one ends
const oraciones = computed(() => (respuesta.value?.texto ?? '').split(/(?<=[.!?])\s+/).filter(Boolean))
/*
 * Screens 1 and 2 are ONE answer: what to say and then its example, as a single list of sentences. Screen 1
 * takes whole sentences while they fit (about 8 lines, ~85 words, at the normal font size in landscape) and
 * screen 2 goes on with the next one, so a sentence is never cut between the two phones. A fixed budget, not
 * "the middle": while the answer streams in, a sentence never jumps from one screen to the other.
 * The white / gray alternation runs across both, and the example's first sentence carries a small label (real or illustrative).
 */
const CABEN_EN_1 = 520
const espacios = (t) => (t ?? '').replace(/\s+/g, ' ').trim()
// The example now comes woven into the answer (the server sends which sentences it is): it isn't added again at the end
const ejemploDentro = computed(() => !!ejemplo.value?.frase && espacios(respuesta.value?.texto).includes(espacios(ejemplo.value.frase)))
const partes = computed(() => {
  if (!ejemploDentro.value)
    return [
      ...oraciones.value.map((t) => ({ t, ejemplo: false })),
      ...oracionesEjemplo.value.map((t, i) => ({ t, ejemplo: true, primera: i === 0 })),
    ].map((p, i) => ({ ...p, i }))
  // Woven in: only a real (lived) example carries a small mark where it starts; an illustrative one just reads as part of the answer
  const primera = espacios(oracionesEjemplo.value[0])
  return oraciones.value.map((t, i) => ({ t, i, ejemplo: false, primera: !ilustrativo.value && espacios(t) === primera }))
})
const corte = computed(() => {
  let suma = 0
  let k = 0
  for (const p of partes.value) {
    // The first sentence always goes on screen 1; after it, only a sentence that fits entirely
    if (k > 0 && suma + p.t.length > CABEN_EN_1) break
    suma += p.t.length + 1
    k++
  }
  return k
})
const parte1 = computed(() => partes.value.slice(0, corte.value))
const parte2 = computed(() => partes.value.slice(corte.value))
/*
 * Fit to the screen: the 520-character cut is only an estimate (phones and font sizes differ), so after every
 * change each screen shrinks its answer text step by step until nothing runs past the bottom. It never grows
 * above the A+/A− size, and never goes below 55% of it.
 */
const caja1 = ref(null)
const caja2 = ref(null)
async function ajustarLetra() {
  await nextTick()
  const caja = pantalla.value === '1' ? caja1.value : pantalla.value === '2' ? caja2.value : null
  if (!caja) return
  let a = 1
  caja.style.setProperty('--ajuste', a)
  // Calibrating: the real A−/A+ size, never shrunk to fit
  if (calibrando.value) return
  // Expanded: screen 2 keeps the normal size and scrolls to the newest part
  if (caja === caja2.value && extra.value.length) {
    caja.scrollTop = caja.scrollHeight
    return
  }
  while (caja.scrollHeight > caja.clientHeight + 1 && a > 0.55) {
    a = +(a - 0.05).toFixed(2)
    caja.style.setProperty('--ajuste', a)
  }
}
watch([parte1, parte2, letra, pantalla, () => respuesta.value?.codigo, extra, calibrando], ajustarLetra, { flush: 'post' })
onMounted(() => window.addEventListener('resize', ajustarLetra))
onBeforeUnmount(() => window.removeEventListener('resize', ajustarLetra))

/*
 * Screen 0, Claude's whole answer, in pages: the sheet is exactly N lines tall (no line cut in half) and each
 * page moves N − 1 lines, so the last line of a page is the first of the next one (you never lose your place).
 */
const textoCero = computed(() => (calibrando.value ? TEXTO_CALIBRACION : (claude.value?.texto ?? '')))
// Text and ``` code, in order; the text as sentences (white and grey, like screen 1), keeping its line breaks
const trozosCero = computed(() => {
  const out = []
  let k = 0
  textoCero.value.split(/```[^\n]*\n?/).forEach((t, i) => {
    if (!t) return
    if (i % 2) out.push({ k: k++, codigo: true, t: t.replace(/\n$/, '') + '\n' })
    // Inline `code` is read out loud as words: without its backticks
    else for (const o of t.replace(/`([^`\n]+)`/g, '$1').split(/(?<=[.!?])(?=\s)/)) out.push({ k: k++, codigo: false, t: o })
  })
  return out
})
const hoja = ref(null)
const pagina = ref(0)
const paginas = ref(1)
let lineas = 1
let alto = 0
async function medirHoja() {
  await nextTick()
  const h = hoja.value
  if (!h) return
  const caja = h.parentElement
  h.style.height = ''
  h.style.paddingBottom = ''
  const texto = h.firstElementChild
  alto = parseFloat(getComputedStyle(texto ?? h).lineHeight) || 24
  lineas = Math.max(2, Math.floor(caja.clientHeight / alto))
  // Each page starts on the line after the last one you read: no line shows twice
  const paso = lineas * alto
  h.style.height = `${paso}px`
  const contenido = h.scrollHeight
  paginas.value = Math.max(1, Math.ceil((contenido - 1) / paso))
  // Blank space after the text, so the last page also starts where the previous one ended
  h.style.paddingBottom = `${paso}px`
  if (pagina.value > paginas.value - 1) pagina.value = paginas.value - 1
  h.scrollTop = pagina.value * paso
}
function moverPagina(paso) {
  if (pantalla.value !== '0') return
  pagina.value = Math.min(paginas.value - 1, Math.max(0, pagina.value + paso))
  void medirHoja()
}
// A new answer starts on page 1; while it is written, the page stays where you are
watch(() => claude.value?.id, () => (pagina.value = 0))
watch([textoCero, letra, pantalla, calibrando], medirHoja, { flush: 'post' })
onMounted(() => {
  window.addEventListener('resize', medirHoja)
  // The web font changes the line height: measure again once it has loaded
  document.fonts?.ready.then(medirHoja)
})
onBeforeUnmount(() => window.removeEventListener('resize', medirHoja))
</script>

<template>
  <div class="ent" :style="{ '--letra': letra }">
    <header class="ent__barra">
      <RouterLink :to="{ name: 'admin-entrevista' }" class="ent__volver" aria-label="Volver a las salas">←</RouterLink>
      <span class="ent__punto" :class="{ 'ent__punto--ok': conectado }" :title="conectado ? 'Conectado' : 'Sin conexión'" />
      <span class="ent__sala">{{ salaNombre || salaId }}</span>
      <span v-if="entrevista" class="ent__entrevista" :title="entrevista.titulo">{{ entrevista.titulo }}</span>
      <span class="ent__oido" :class="{ 'ent__oido--ok': oidos > 0 }">{{ oidos > 0 ? 'oído ✓' : 'sin oído' }}</span>
      <span v-if="pensando" class="ent__pensando">pensando…</span>
      <span class="ent__espacio" />
      <button v-for="p in ['0', '1', '2', '3']" :key="p" class="ent__tab" :class="{ 'ent__tab--activa': pantalla === p }" @click="cambiarPantalla(p)">
        {{ p }}
      </button>
      <button class="ent__tab" aria-label="Letra más chica" @click="letra = Math.max(0.5, +(letra - 0.02).toFixed(2))">A−</button>
      <span v-if="calibrando" class="ent__tamano">{{ Math.round(letra * 100) }}%</span>
      <button class="ent__tab" aria-label="Letra más grande" @click="letra = Math.min(2, +(letra + 0.02).toFixed(2))">A+</button>
      <button
        v-if="conPantallaCompleta"
        class="ent__tab"
        :class="{ 'ent__tab--activa': completa }"
        :aria-label="completa ? 'Salir de pantalla completa' : 'Pantalla completa'"
        @click="alternarCompleta"
      >
        ⛶
      </button>
    </header>

      <p v-if="error" class="ent__error">{{ error }}</p>

      <!-- 0: Claude's whole answer, page by page (↓ / ↑) -->
      <section v-if="pantalla === '0'" class="ent__cuerpo ent__cuerpo--cero">
        <p v-if="claude?.pregunta && !calibrando" class="ent__pregunta ent__pregunta--arriba">
          “{{ claude.pregunta }}”<span v-if="claude.ms" class="ent__ms"> · {{ (claude.ms / 1000).toFixed(1) }} s</span>
        </p>
        <div class="ent__marco">
          <div v-if="textoCero" ref="hoja" class="ent__hoja">
            <p class="ent__decir ent__claude">
              <span
                v-for="t in trozosCero"
                :key="t.k"
                :class="t.codigo ? 'ent__claude-codigo' : t.k % 2 ? 'ent__oracion--gris' : 'ent__claude-oracion'"
                >{{ t.t }}</span
              ><span v-if="claude && !claude.listo && !calibrando" class="ent__cursor">▍</span>
            </p>
          </div>
          <p v-else class="ent__vacio">{{ motor === 'openai' ? 'Las respuestas van en la pantalla 1.' : 'Esperando una pregunta…' }}</p>
        </div>
        <p v-if="textoCero && paginas > 1" class="ent__paginas">
          {{ pagina + 1 }} / {{ paginas }} <span v-if="pagina < paginas - 1">↓</span>
        </p>
      </section>

      <!-- 1: what to say -->
      <section v-else-if="pantalla === '1'" ref="caja1" class="ent__cuerpo">
        <template v-if="respuesta">
          <!-- What to say, as spoken sentences (older answers came as a title + points) -->
          <p v-if="respuesta.texto" class="ent__decir">
            <template v-for="p in parte1" :key="p.i">
              <span class="ent__oracion" :class="{ 'ent__oracion--gris': p.i % 2 }">{{ p.t }}</span>
            </template>
            <span v-if="parte2.length" class="ent__sigue">→ 2</span>
          </p>
          <template v-else>
            <h1 class="ent__titular">{{ respuesta.titular }}</h1>
            <ul class="ent__puntos">
              <li v-for="(p, i) in respuesta.puntos" :key="i">{{ p }}</li>
            </ul>
          </template>
          <p class="ent__pregunta">“{{ pregunta }}”<span v-if="ms" class="ent__ms"> · {{ (ms / 1000).toFixed(1) }} s</span></p>
        </template>
        <p v-else class="ent__vacio">Esperando una pregunta…</p>
      </section>

      <!-- 2: the rest of the answer (it goes on where screen 1 ends), a coding exercise's code, and what is being heard -->
      <section v-else-if="pantalla === '2'" class="ent__cuerpo ent__cuerpo--dos">
        <div ref="caja2" class="ent__ejemplo">
          <p v-if="parte2.length" class="ent__decir">
            <template v-for="p in parte2" :key="p.i">
              <span class="ent__oracion" :class="{ 'ent__oracion--gris': p.i % 2 }">{{ p.t }}</span>
            </template>
          </p>
          <p v-else-if="respuesta?.texto && !extra.length" class="ent__vacio ent__vacio--chico">(continúa en 1)</p>
          <p v-else-if="!respuesta" class="ent__vacio ent__vacio--chico">Aquí sigue la respuesta de la pantalla 1.</p>
          <p v-for="(t, k) in extra" :key="`x${k}`" class="ent__decir ent__extra">
            <span class="ent__extra-marca">+{{ k + 1 }}</span>
            <span v-for="(o, j) in oracionesDe(t)" :key="j" class="ent__oracion" :class="{ 'ent__oracion--gris': j % 2 }">{{ o }} </span>
          </p>
          <p v-if="ampliando" class="ent__nota">Ampliando…</p>
          <template v-if="respuesta?.codigo">
            <p class="ent__etiqueta ent__etiqueta--codigo">Code</p>
            <pre class="ent__codigo">{{ respuesta.codigo }}</pre>
          </template>
        </div>

        <!-- At the bottom, small: the keywords and what is being heard, so the answer keeps most of the screen -->
        <div class="ent__oyendo">
          <p class="ent__etiqueta ent__etiqueta--fila">
            <span>Escuchando{{ modelo ? ` · ${modelo}` : '' }}</span>
            <span v-for="k in respuesta?.palabrasClave ?? []" :key="k" class="ent__chip ent__chip--clave ent__chip--chica">{{ k }}</span>
          </p>
          <p class="ent__escuchado">{{ escuchado || '…' }}</p>
        </div>
      </section>

      <!-- 3: actions -->
      <section v-else class="ent__cuerpo ent__cuerpo--dos">
        <div class="ent__acciones">
          <button class="ent__accion" :disabled="capturando || oidos === 0" @click="capturar">
            {{ capturando ? 'Capturando…' : '📷 Capturar y resolver' }}
          </button>
          <button class="ent__accion" @click="forzar">Responder ahora</button>
          <button v-if="motor !== 'claude'" class="ent__accion" :disabled="!respuesta || pensando || ampliando" @click="ampliar">
            {{ ampliando ? 'Ampliando…' : '➕ Ampliar respuesta (pantalla 2)' }}
          </button>
          <button class="ent__accion ent__secundario" :disabled="!(motor === 'claude' ? claude : respuesta)" @click="otra">Otra respuesta</button>
          <button class="ent__accion ent__secundario" @click="limpiar">Limpiar</button>
          <button class="ent__accion ent__secundario" :class="{ 'ent__accion--activa': calibrando }" @click="calibrar">
            {{ calibrando ? '✓ Quitar texto de calibración' : '🔤 Texto de calibración (todos los teléfonos)' }}
          </button>
        </div>
        <div v-if="opcionesCaptura.length" class="ent__opciones">
          <p class="ent__etiqueta">La captura tiene {{ opcionesCaptura.length }} preguntas: ¿cuál respondo?</p>
          <button v-for="(q, i) in opcionesCaptura" :key="i" class="ent__opcion" :disabled="pensando" @click="elegirCaptura(i)">
            <strong>{{ i + 1 }}.</strong> {{ q }}
          </button>
          <button class="ent__opcion ent__secundario" :disabled="pensando" @click="elegirCaptura(-1)">Todas, en orden</button>
        </div>
        <p v-if="oidos === 0" class="ent__nota">escuchar.py no está conectado: la captura no está disponible.</p>
        <p v-else-if="pensando" class="ent__nota">Pensando…</p>

        <div class="ent__captura">
          <template v-if="captura">
            <p class="ent__etiqueta">Última captura · {{ new Date(captura.en).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) }}</p>
            <img :src="captura.imagen" alt="Captura de la pantalla de la PC" class="ent__captura-img" @click="capturaGrande = true" />
          </template>
          <p v-else class="ent__vacio ent__vacio--chico">Aquí sale la captura de la pantalla de la PC.</p>
        </div>

        <div class="ent__oyendo">
          <p class="ent__etiqueta">Escuchando{{ modelo ? ` · ${modelo}` : '' }}</p>
          <p class="ent__escuchado">{{ escuchado || '…' }}</p>
        </div>

        <div v-if="capturaGrande && captura" class="ent__visor" @click="capturaGrande = false">
          <img :src="captura.imagen" alt="Captura de la pantalla de la PC" />
        </div>
      </section>

      <p v-if="sinWakeLock" class="ent__aviso">La pantalla puede apagarse: súbele el tiempo de apagado en el teléfono.</p>
  </div>
</template>

<style scoped>
.ent {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #000;
  color: #f5f0e6;
  font-family: var(--font-body);
  font-size: calc(18px * var(--letra));
  overflow: hidden;
}
.ent__barra {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  font-size: 13px;
  color: #9a917f;
  border-bottom: 1px solid #222;
}
.ent__punto {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #c0392b;
}
.ent__punto--ok {
  background: #2ecc71;
}
.ent__volver {
  padding: 0 6px;
  color: inherit;
  text-decoration: none;
  font-size: 16px;
}
.ent__sala {
  color: #f5f0e6;
  font-weight: 600;
  max-width: 30vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ent__entrevista {
  color: #a8a8a8;
  max-width: 28vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ent__oido--ok {
  color: #2ecc71;
}
.ent__pensando {
  color: var(--accent);
  animation: latir 1s ease-in-out infinite;
}
@keyframes latir {
  50% {
    opacity: 0.35;
  }
}
.ent__espacio {
  flex: 1;
}
.ent__tab {
  min-width: 34px;
  padding: 4px 8px;
  border: 1px solid #333;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
}
.ent__tab--activa {
  border-color: var(--accent);
  color: var(--accent);
}
.ent__cuerpo {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 24px;
}
.ent__titular {
  margin: 0 0 0.6em;
  font-family: var(--font-body);
  font-size: 1.7em;
  line-height: 1.15;
  color: var(--accent);
}
.ent__oracion {
  color: #ffffff;
}
/* The space between sentences, a bit wider than a normal one */
.ent__oracion + .ent__oracion {
  margin-left: 0.45em;
}
.ent__oracion--gris {
  color: #a8a8a8;
}
.ent__decir {
  margin: 0;
  font-size: calc(1.45em * var(--ajuste, 1));
  line-height: 1.35;
}
.ent__puntos {
  margin: 0;
  padding-left: 1.1em;
  font-size: 1.3em;
  line-height: 1.3;
}
.ent__puntos li + li {
  margin-top: 0.45em;
}
.ent__pregunta {
  margin-top: 1.2em;
  font-size: 0.8em;
  color: #8a8270;
}
.ent__ms {
  color: #5f5848;
}
.ent__etiqueta {
  margin: 0 0 0.3em;
  font-size: 0.75em;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #8a8270;
}
.ent__proyecto {
  color: var(--accent);
  text-transform: none;
  letter-spacing: normal;
  word-break: break-word;
}
/* Where the example starts inside the answer: lived (accent) or only illustrative (gray) */
.ent__decir > .ent__sigue {
  margin-left: 0.5em;
  font-size: 0.6em;
  color: var(--accent);
}
.ent__etiqueta--fila {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.ent__chip--chica {
  padding: 0 8px;
  font-size: 1.1em;
  text-transform: none;
  letter-spacing: normal;
}
.ent__etiqueta--codigo {
  margin-top: 0.8em;
}
.ent__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0.6em 0;
}
.ent__chip {
  padding: 3px 10px;
  border-radius: 999px;
  background: #1d1a14;
  border: 1px solid #3a3426;
  font-size: 0.9em;
}
.ent__chip--clave {
  color: var(--accent);
  font-size: 1.05em;
}
/* Screen 0: the question on top, the answer in a sheet exactly N lines tall, the page number at the bottom */
.ent__cuerpo--cero {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: 8px;
}
.ent__pregunta--arriba {
  margin: 0 0 0.5em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ent__marco {
  flex: 1;
  min-height: 0;
}
.ent__hoja {
  overflow: hidden;
}
.ent__claude {
  white-space: pre-wrap;
}
.ent__claude-oracion {
  color: #ffffff;
}
.ent__claude-codigo {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #9fd4ff;
}
.ent__cursor {
  color: var(--accent);
}
.ent__paginas {
  margin: 4px 0 0;
  text-align: right;
  font-size: 0.8em;
  color: var(--accent);
}
.ent__cuerpo--dos {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}
.ent__ejemplo {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.ent__oyendo {
  border-top: 1px solid #222;
  padding-top: 6px;
}
.ent__escuchado {
  margin: 0;
  font-size: 0.95em;
  line-height: 1.35;
  color: #b8af9c;
  /* Only the latest lines: the question so far */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ent__vacio--chico {
  margin-top: 15vh;
}
.ent__codigo {
  margin: 0 0 0.8em;
  padding: 10px 12px;
  max-height: 55vh;
  overflow: auto;
  border-radius: 10px;
  background: #15130f;
  border: 1px solid #2a2620;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85em;
  line-height: 1.4;
  white-space: pre;
}
.ent__extra {
  margin-top: 0.6em;
  padding-top: 0.5em;
  border-top: 1px dashed #3a3426;
}
.ent__extra-marca {
  margin-right: 6px;
  font-size: 0.6em;
  color: var(--accent);
  vertical-align: middle;
}
.ent__opciones {
  display: grid;
  gap: 8px;
}
.ent__opcion {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #3a3426;
  background: #1d1a14;
  color: inherit;
  font: inherit;
  font-size: 0.95em;
  text-align: left;
  cursor: pointer;
}
.ent__opcion:disabled {
  opacity: 0.5;
}
.ent__tamano {
  align-self: center;
  font-size: 0.8rem;
  opacity: 0.8;
  min-width: 3ch;
  text-align: center;
}

.ent__accion--activa {
  outline: 2px solid currentColor;
}

.ent__acciones {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.ent__nota {
  margin: 0;
  font-size: 0.85em;
  color: #8a8270;
}
.ent__captura {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.ent__captura-img {
  display: block;
  width: 100%;
  border-radius: 8px;
  border: 1px solid #2a2620;
  cursor: zoom-in;
}
.ent__visor {
  position: fixed;
  inset: 0;
  z-index: 20;
  overflow: auto;
  background: #000;
  cursor: zoom-out;
}
.ent__visor img {
  display: block;
  min-width: 100%;
  max-width: none;
  height: auto;
}
.ent__accion {
  padding: 18px 8px;
  border: 0;
  border-radius: 12px;
  background: var(--accent);
  color: #111;
  font: inherit;
  font-size: 1.05em;
  font-weight: 700;
}
.ent__accion:disabled {
  opacity: 0.45;
}
.ent__accion.ent__secundario {
  background: #2a2620;
  color: #f5f0e6;
}
.ent__vacio {
  margin-top: 30vh;
  text-align: center;
  color: #5f5848;
}
.ent__error,
.ent__aviso {
  margin: 0;
  padding: 6px 12px;
  font-size: 13px;
  background: #3a1410;
  color: #f2b8ae;
}
.ent__aviso {
  background: #1d1a14;
  color: #9a917f;
}
</style>
