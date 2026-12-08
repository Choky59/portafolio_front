<script setup>
/**
 * Copiloto de entrevistas: one of the three phones above the monitor.
 *   ?p=1  the answer (headline + 3 points), big
 *   ?p=2  the example project
 *   ?p=3  what the interviewer is saying, keywords and the buttons
 * Talks to the backend's Socket.IO namespace /entrevista (see portafolio_back/src/entrevista).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { io } from 'socket.io-client'

const CLAVE_KEY = 'entrevista:clave'
const LETRA_KEY = 'entrevista:letra'

const route = useRoute()
const router = useRouter()
const pantalla = computed(() => (['1', '2', '3'].includes(String(route.query.p)) ? String(route.query.p) : '1'))

const clave = ref(localStorage.getItem(CLAVE_KEY) || '')
const claveEscrita = ref('')
const pedirClave = ref(!clave.value)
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
  // The copilot runs on the game server (VITE_JUEGO_URL, the home Linux server); VITE_ENTREVISTA_URL
  // empty (npm run dev:entrevista) = this same host, the local back through the Vite proxy
  const env = import.meta.env
  const base = (env.VITE_ENTREVISTA_URL ?? (env.VITE_JUEGO_URL || env.VITE_API_URL || '')).replace(/\/+$/, '')
  socket = io(`${base}/entrevista`, { auth: { clave: clave.value, rol: 'pantalla' }, transports: ['websocket'] })

  socket.on('connect', () => {
    conectado.value = true
    error.value = ''
  })
  socket.on('disconnect', () => (conectado.value = false))
  socket.on('connect_error', (e) => {
    conectado.value = false
    if (e.message === 'clave') {
      pedirClave.value = true
      socket.disconnect()
    } else {
      error.value = 'Sin conexión con el back (¿está corriendo con OPENAI_API_KEY y ENTREVISTA_CLAVE?)'
    }
  })

  socket.on('estado', (e) => {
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
    if (pantalla.value !== '3') frases.value = []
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

function guardarClave() {
  const c = claveEscrita.value.trim()
  if (!c) return
  clave.value = c
  localStorage.setItem(CLAVE_KEY, c)
  pedirClave.value = false
  claveEscrita.value = ''
  conectar()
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

onMounted(() => {
  if (clave.value) conectar()
  mantenerEncendida()
  document.addEventListener('visibilitychange', alVolver)
})
onBeforeUnmount(() => {
  socket?.disconnect()
  candado?.release().catch(() => {})
  document.removeEventListener('visibilitychange', alVolver)
})

const escuchado = computed(() => [...frases.value, parcial.value].filter(Boolean).join(' '))
const ejemplo = computed(() => respuesta.value?.ejemplo ?? null)
</script>

<template>
  <div class="ent" :style="{ '--letra': letra }">
    <header class="ent__barra">
      <span class="ent__punto" :class="{ 'ent__punto--ok': conectado }" :title="conectado ? 'Conectado' : 'Sin conexión'" />
      <span class="ent__oido" :class="{ 'ent__oido--ok': oidos > 0 }">{{ oidos > 0 ? 'oído ✓' : 'sin oído' }}</span>
      <span v-if="pensando" class="ent__pensando">pensando…</span>
      <span class="ent__espacio" />
      <button v-for="p in ['1', '2', '3']" :key="p" class="ent__tab" :class="{ 'ent__tab--activa': pantalla === p }" @click="cambiarPantalla(p)">
        {{ p }}
      </button>
      <button class="ent__tab" aria-label="Letra más chica" @click="letra = Math.max(0.6, +(letra - 0.1).toFixed(1))">A−</button>
      <button class="ent__tab" aria-label="Letra más grande" @click="letra = Math.min(2, +(letra + 0.1).toFixed(1))">A+</button>
    </header>

    <form v-if="pedirClave" class="ent__clave" @submit.prevent="guardarClave">
      <label for="clave">Clave (ENTREVISTA_CLAVE)</label>
      <input id="clave" v-model="claveEscrita" type="password" autocomplete="off" autofocus />
      <button type="submit">Conectar</button>
    </form>

    <template v-else>
      <p v-if="error" class="ent__error">{{ error }}</p>

      <!-- 1: what to say -->
      <section v-if="pantalla === '1'" class="ent__cuerpo">
        <template v-if="respuesta">
          <h1 class="ent__titular">{{ respuesta.titular }}</h1>
          <ul class="ent__puntos">
            <li v-for="(p, i) in respuesta.puntos" :key="i">{{ p }}</li>
          </ul>
          <p class="ent__pregunta">“{{ pregunta }}”<span v-if="ms" class="ent__ms"> · {{ (ms / 1000).toFixed(1) }} s</span></p>
        </template>
        <p v-else class="ent__vacio">Esperando una pregunta…</p>
      </section>

      <!-- 2: the example project -->
      <section v-else-if="pantalla === '2'" class="ent__cuerpo">
        <template v-if="ejemplo">
          <p class="ent__etiqueta">Example{{ proyecto ? ` · ${proyecto.anios}` : '' }}</p>
          <h1 class="ent__proyecto">{{ proyecto?.titulo ?? ejemplo.proyecto }}</h1>
          <p class="ent__frase">{{ ejemplo.frase }}</p>
          <template v-if="proyecto">
            <ul class="ent__puntos ent__puntos--chicos">
              <li v-for="(r, i) in proyecto.loQueHice" :key="i">{{ r }}</li>
            </ul>
            <div class="ent__chips">
              <span v-for="s in proyecto.stack" :key="s" class="ent__chip">{{ s }}</span>
            </div>
            <p class="ent__desc">{{ proyecto.resumen }}</p>
          </template>
        </template>
        <p v-else class="ent__vacio">Aquí sale el proyecto de ejemplo.</p>
      </section>

      <!-- 3: what is being heard + controls -->
      <section v-else class="ent__cuerpo ent__cuerpo--oido">
        <p class="ent__etiqueta">Escuchando{{ modelo ? ` · ${modelo}` : '' }}</p>
        <p class="ent__escuchado">{{ escuchado || '…' }}</p>
        <div v-if="respuesta?.palabrasClave?.length" class="ent__chips">
          <span v-for="k in respuesta.palabrasClave" :key="k" class="ent__chip ent__chip--clave">{{ k }}</span>
        </div>
        <div class="ent__botones">
          <button @click="forzar">Responder ya</button>
          <button @click="otra">Otra</button>
          <button class="ent__secundario" @click="limpiar">Limpiar</button>
        </div>
      </section>

      <p v-if="sinWakeLock" class="ent__aviso">La pantalla puede apagarse: súbele el tiempo de apagado en el teléfono.</p>
    </template>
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
.ent__puntos {
  margin: 0;
  padding-left: 1.1em;
  font-size: 1.3em;
  line-height: 1.3;
}
.ent__puntos li + li {
  margin-top: 0.45em;
}
.ent__puntos--chicos {
  font-size: 1em;
  margin-top: 0.8em;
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
.ent__desc {
  color: #b8af9c;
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
.ent__escuchado {
  font-size: 1.15em;
  line-height: 1.35;
  min-height: 4em;
}
.ent__botones {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
  margin-top: 1em;
}
.ent__botones button,
.ent__clave button {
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
.ent__clave {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 24px 16px;
}
.ent__clave input {
  padding: 12px;
  border-radius: 10px;
  border: 1px solid #333;
  background: #111;
  color: inherit;
  font: inherit;
}
</style>
