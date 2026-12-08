<script setup>
/**
 * Copiloto de entrevistas: one of the two phones above the monitor, inside one sala (the PC
 * where interviewer/escuchar.py runs, see /admin/entrevista).
 *   ?p=1  what to say, big
 *   ?p=2  the example project, what the interviewer is saying and the buttons
 * Talks to the backend's Socket.IO namespace /entrevista (see portafolio_back/src/entrevista),
 * entered with the admin session.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
// Two phones: 1 = what to say, 2 = the rest (an old ?p=3 link opens 2)
const pantalla = computed(() => (['2', '3'].includes(String(route.query.p)) ? '2' : '1'))
const salaId = computed(() => String(route.params.sala || ''))
const salaNombre = ref('')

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

  socket.on('estado', (e) => {
    if (e.sala) salaNombre.value = e.sala.nombre
    frases.value = e.frases
    oidos.value = e.oidos
    modelo.value = e.modelo
    mostrar(e.actual)
    if (!e.actual) {
      pregunta.value = ''
      respuesta.value = null
      proyecto.value = null
    }
    pensando.value = false
  })
  socket.on('oidos', (n) => (oidos.value = n))
  socket.on('oido:parcial', (t) => (parcial.value = t))
  socket.on('oido:frase', (f) => {
    frases.value = f
    parcial.value = ''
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
    proyecto.value = null
    ms.value = null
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
}

function cambiarPantalla(p) {
  router.replace({ query: { ...route.query, p } })
}

const forzar = () => socket?.emit('respuesta:forzar')
const otra = () => socket?.emit('respuesta:otra')
const limpiar = () => socket?.emit('pregunta:limpiar')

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
const MODOS = { past: 'PAST · I did', would: 'I WOULD…', present: 'PRESENT · it is' }
// The five structures (memorize these, not the answers)
const ESTRUCTURAS = {
  intro: 'INTRO · PRESENT → PAST → FUTURE',
  behavioral: 'STAR · SITUATION → TASK → ACTION → RESULT',
  hypothetical: 'APPROACH → REASON → OUTCOME',
  tradeoff: 'CONCEPT → TRADE-OFFS → EXAMPLE',
  definition: 'WHAT → HOW → BENEFIT',
}
const etiqueta = computed(() => {
  const r = respuesta.value
  if (!r) return ''
  const estructura = ESTRUCTURAS[r.tipo] ?? ''
  const tiempo = r.tipo === 'intro' ? '' : (MODOS[r.modo] ?? '')
  return [estructura, tiempo].filter(Boolean).join(' · ')
})
// The answer split in sentences: they alternate white / light gray, so you see where each one ends
const oraciones = computed(() => (respuesta.value?.texto ?? '').split(/(?<=[.!?])\s+/).filter(Boolean))
</script>

<template>
  <div class="ent" :style="{ '--letra': letra }">
    <header class="ent__barra">
      <RouterLink :to="{ name: 'admin-entrevista' }" class="ent__volver" aria-label="Volver a las salas">←</RouterLink>
      <span class="ent__punto" :class="{ 'ent__punto--ok': conectado }" :title="conectado ? 'Conectado' : 'Sin conexión'" />
      <span class="ent__sala">{{ salaNombre || salaId }}</span>
      <span class="ent__oido" :class="{ 'ent__oido--ok': oidos > 0 }">{{ oidos > 0 ? 'oído ✓' : 'sin oído' }}</span>
      <span v-if="pensando" class="ent__pensando">pensando…</span>
      <span class="ent__espacio" />
      <button v-for="p in ['1', '2']" :key="p" class="ent__tab" :class="{ 'ent__tab--activa': pantalla === p }" @click="cambiarPantalla(p)">
        {{ p }}
      </button>
      <button class="ent__tab" aria-label="Letra más chica" @click="letra = Math.max(0.6, +(letra - 0.1).toFixed(1))">A−</button>
      <button class="ent__tab" aria-label="Letra más grande" @click="letra = Math.min(2, +(letra + 0.1).toFixed(1))">A+</button>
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

      <!-- 1: what to say -->
      <section v-if="pantalla === '1'" class="ent__cuerpo">
        <template v-if="respuesta">
          <!-- What to say, as spoken sentences (older answers came as a title + points) -->
          <!-- The structure for this kind of question and the tense to keep while speaking -->
          <p v-if="etiqueta" class="ent__modo" :class="`ent__modo--${respuesta.modo || 'present'}`">{{ etiqueta }}</p>
          <p v-if="respuesta.texto" class="ent__decir">
            <span v-for="(o, i) in oraciones" :key="i" class="ent__oracion" :class="{ 'ent__oracion--gris': i % 2 }">{{ o }}</span>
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

      <!-- 2: the example project (one short sentence to say), what is being heard and the buttons -->
      <section v-else class="ent__cuerpo ent__cuerpo--dos">
        <div class="ent__ejemplo">
          <template v-if="ejemplo">
            <p class="ent__etiqueta">Example{{ proyecto ? ` · ${proyecto.anios}` : '' }}</p>
            <h1 class="ent__proyecto">{{ proyecto?.titulo ?? ejemplo.proyecto }}</h1>
            <p class="ent__frase">{{ ejemplo.frase }}</p>
          </template>
          <p v-else class="ent__vacio ent__vacio--chico">Aquí sale el proyecto de ejemplo.</p>
          <div v-if="respuesta?.palabrasClave?.length" class="ent__chips">
            <span v-for="k in respuesta.palabrasClave" :key="k" class="ent__chip ent__chip--clave">{{ k }}</span>
          </div>
        </div>

        <div class="ent__oyendo">
          <p class="ent__etiqueta">Escuchando{{ modelo ? ` · ${modelo}` : '' }}</p>
          <p class="ent__escuchado">{{ escuchado || '…' }}</p>
        </div>
        <div class="ent__botones">
          <button @click="forzar">Responder ya</button>
          <button @click="otra">Otra</button>
          <button class="ent__secundario" @click="limpiar">Limpiar</button>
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
.ent__modo {
  display: inline-block;
  margin: 0 0 0.5em;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.75em;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #111;
  background: #f5c542;
}
.ent__modo--past {
  background: #7fb3ff;
}
.ent__modo--present {
  background: #9be3a8;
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
  font-size: 1.45em;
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
  margin: 0 0 0.4em;
  font-family: var(--font-body);
  font-size: 1.5em;
  color: var(--accent);
  word-break: break-word;
}
.ent__frase {
  font-size: 1.3em;
  line-height: 1.3;
  margin: 0 0 0.8em;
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
  padding-top: 8px;
}
.ent__escuchado {
  margin: 0;
  font-size: 0.95em;
  line-height: 1.35;
  color: #b8af9c;
  /* Only the latest lines: the question so far */
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ent__vacio--chico {
  margin-top: 15vh;
}
.ent__botones {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
}
.ent__botones button {
  padding: 14px 8px;
  border: 0;
  border-radius: 12px;
  background: var(--accent);
  color: #111;
  font: inherit;
  font-weight: 700;
}
.ent__botones .ent__secundario {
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
