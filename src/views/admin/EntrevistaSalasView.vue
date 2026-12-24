<script setup>
/**
 * Copiloto de entrevistas: one card per sala, i.e. per interviewer/escuchar.py running on a PC.
 * While it listens, the card says so and shows what it hears; tapping it opens the sala's screens
 * (/admin/entrevista/:sala, one phone per ?p=1·2·3).
 * A PC can have many interviews: the card shows the current one and starts a new one; the past
 * ones are in the history (/admin/entrevista/historial).
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../../composables/useSession'
import { conectarEntrevista, hace, pedirPantallaCompleta } from '../../composables/useEntrevista'

const router = useRouter()
const { token, cerrar } = useSession()

const salas = ref([])
const conectado = ref(false)
const error = ref('')
const ahora = ref(Date.now())
let socket = null
let reloj = null

// Listening first, then the most recent
const ordenadas = computed(() =>
  [...salas.value].sort((a, b) => (b.oidos > 0) - (a.oidos > 0) || new Date(b.desde) - new Date(a.desde)),
)

onMounted(() => {
  socket = conectarEntrevista(token.value)
  socket.on('connect', () => {
    conectado.value = true
    error.value = ''
  })
  socket.on('disconnect', () => (conectado.value = false))
  socket.on('connect_error', async (e) => {
    conectado.value = false
    if (e.message === 'sesion') {
      await cerrar()
      router.replace({ name: 'login', query: { redirect: '/admin/entrevista' } })
    } else {
      error.value = 'No hay conexión con el servidor del copiloto.'
    }
  })
  socket.on('salas', (l) => (salas.value = l))
  reloj = setInterval(() => (ahora.value = Date.now()), 15000)
})

onBeforeUnmount(() => {
  socket?.disconnect()
  clearInterval(reloj)
})

// "Nueva entrevista": the small form open on one card at a time
const nueva = reactive({ sala: '', titulo: '', empresa: '', descripcion: '', enviando: false })
function abrirNueva(s) {
  Object.assign(nueva, { sala: s.id, titulo: '', empresa: '', descripcion: '', enviando: false })
}
function pedir(evento, datos) {
  return new Promise((ok) => {
    if (!socket?.connected) return ok({ ok: false })
    socket.timeout(8000).emit(evento, datos, (err, r) => ok(err ? { ok: false } : r))
  })
}
async function crearNueva() {
  nueva.enviando = true
  const r = await pedir('entrevista:nueva', {
    sala: nueva.sala,
    titulo: nueva.titulo,
    empresa: nueva.empresa,
    descripcion: nueva.descripcion,
  })
  nueva.enviando = false
  if (!r?.ok) {
    error.value = 'No se pudo crear la entrevista.'
    return
  }
  const sala = nueva.sala
  nueva.sala = ''
  abrirPreparar(sala, r.entrevista)
}

// Step 2 of an interview: which GitHub projects it uses (the role brief picks them; you can
// change them or use none) and experience pasted for it (e.g. PCB design for a hardware role)
const catalogo = ref([])
const prep = reactive({
  sala: '',
  modo: 'github',
  elegidos: [],
  tocado: false,
  experiencia: '',
  intro: '',
  introTocada: false,
  rehaciendo: false,
  guardando: false,
})
async function abrirPreparar(salaId, e) {
  Object.assign(prep, {
    sala: salaId,
    modo: e?.proyectosAMano && !e.proyectos.length ? 'ninguno' : 'github',
    elegidos: [...(e?.proyectos ?? [])],
    tocado: !!e?.proyectosAMano,
    experiencia: e?.experiencia ?? '',
    intro: e?.presentacion ?? '',
    introTocada: false,
    rehaciendo: false,
    guardando: false,
  })
  if (!catalogo.value.length) {
    const r = await pedir('entrevista:catalogo', {})
    if (r?.ok) catalogo.value = r.proyectos
  }
}
const salaPrep = computed(() => salas.value.find((x) => x.id === prep.sala))
// Until you touch the list, it follows the brief's pick (it arrives a few seconds after "Empezar")
const elegidos = computed(() => (prep.tocado ? prep.elegidos : (salaPrep.value?.entrevista?.proyectos ?? [])))
const eligiendo = computed(() => {
  const e = salaPrep.value?.entrevista
  return !!e && !prep.tocado && e.conDescripcion && !e.conEnfoque
})
// Chosen first, in order; then the rest
const ordenCatalogo = computed(() => {
  const ids = elegidos.value
  const porId = new Map(catalogo.value.map((p) => [p.id, p]))
  return [...ids.map((id) => porId.get(id)).filter(Boolean), ...catalogo.value.filter((p) => !ids.includes(p.id))]
})
function alternar(id) {
  const ids = [...elegidos.value]
  const i = ids.indexOf(id)
  if (i >= 0) ids.splice(i, 1)
  else ids.push(id)
  Object.assign(prep, { elegidos: ids, tocado: true })
}
// The interview's own intro: until you edit it, it follows the one the server writes from the posting
const intro = computed({
  get: () => (prep.introTocada ? prep.intro : (salaPrep.value?.entrevista?.presentacion ?? '')),
  set: (v) => Object.assign(prep, { intro: v, introTocada: true }),
})
const escribiendoIntro = computed(() => {
  const e = salaPrep.value?.entrevista
  return !prep.introTocada && !!e?.conDescripcion && !e.presentacionLista
})
const palabrasIntro = computed(() => intro.value.trim().split(/\s+/).filter(Boolean).length)
async function rehacerIntro() {
  prep.rehaciendo = true
  const r = await pedir('entrevista:presentacion', { sala: prep.sala })
  Object.assign(prep, { rehaciendo: false, introTocada: false, intro: '' })
  if (!r?.ok) error.value = 'No se pudo rehacer la presentación.'
}
const titulo = (id) => catalogo.value.find((p) => p.id === id)?.titulo.split(':')[0] ?? id
async function guardarPreparar() {
  prep.guardando = true
  // null: keep the brief's pick
  const proyectos = prep.modo === 'ninguno' ? [] : prep.tocado && prep.elegidos.length ? prep.elegidos : null
  // The intro goes only if you edited it (empty = back to the written one)
  const r = await pedir('entrevista:preparar', {
    sala: prep.sala,
    proyectos,
    experiencia: prep.experiencia,
    ...(prep.introTocada ? { presentacion: prep.intro.trim() || null } : {}),
  })
  prep.guardando = false
  if (!r?.ok) {
    error.value = 'No se pudieron guardar los proyectos de la entrevista.'
    return
  }
  prep.sala = ''
}
function resumenProyectos(e) {
  if (e.proyectosAMano && !e.proyectos.length) return 'sin proyectos de GitHub'
  if (!e.proyectos.length) return ''
  return `proyectos: ${e.proyectos.map(titulo).join(', ')}`
}

async function terminar(s) {
  if (!confirm(`¿Terminar “${s.entrevista.titulo}”? La siguiente pregunta empieza una nueva.`)) return
  const r = await pedir('entrevista:terminar', { sala: s.id })
  if (!r?.ok) error.value = 'No se pudo terminar la entrevista.'
}

// Full screen right from the tap (the phone above the monitor shows only the copilot)
function abrir(s, p = '1') {
  pedirPantallaCompleta()
  router.push({ name: 'entrevista-sala', params: { sala: s.id }, query: { p } })
}
const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <section>
    <header class="ent-salas__cabeza">
      <h2>Entrevista</h2>
      <RouterLink :to="{ name: 'admin-entrevista-historial' }" class="btn btn--ghost btn--sm">Historial</RouterLink>
      <span class="ent-salas__estado" :class="{ 'ent-salas__estado--ok': conectado }">
        {{ conectado ? 'Conectado al copiloto' : 'Conectando…' }}
      </span>
    </header>
    <p v-if="error" class="ent-salas__error">{{ error }}</p>

    <ul v-if="ordenadas.length" class="ent-salas__lista">
      <li v-for="s in ordenadas" :key="s.id">
        <article
          class="sala card"
          :class="{ 'sala--escuchando': s.oidos > 0 }"
          role="button"
          tabindex="0"
          @click="abrir(s)"
          @keydown.enter="abrir(s)"
        >
          <div class="sala__arriba">
            <span v-if="s.oidos > 0" class="badge-live">Escuchando</span>
            <span v-else class="chip">Dejó de escuchar {{ hace(s.desde, ahora) }}</span>
            <span v-if="s.respondiendo" class="sala__pensando">pensando…</span>
          </div>
          <h3 class="sala__nombre">{{ s.nombre }}</h3>
          <p class="muted sala__desde">
            {{ s.oidos > 0 ? `Escuchando desde las ${hora(s.desde)}` : `Sala ${s.id}` }}
          </p>

          <p v-if="s.parcial || s.pregunta" class="sala__oye">“{{ s.parcial || s.pregunta }}”</p>
          <p v-if="s.titular" class="sala__titular">→ {{ s.titular }}</p>

          <div class="sala__entrevista" @click.stop @keydown.enter.stop>
            <form v-if="nueva.sala === s.id" class="sala__nueva" @submit.prevent="crearNueva">
              <input v-model="nueva.titulo" class="input" maxlength="120" placeholder="Título (opcional)" />
              <input v-model="nueva.empresa" class="input" maxlength="120" placeholder="Empresa (opcional)" />
              <textarea
                v-model="nueva.descripcion"
                class="input sala__descripcion"
                maxlength="15000"
                placeholder="Pega la descripción del puesto: las respuestas se adaptan al rol (opcional)"
              />
              <div class="sala__botones">
                <button type="submit" class="btn btn--sm" :disabled="nueva.enviando">
                  {{ nueva.enviando ? 'Creando…' : 'Empezar' }}
                </button>
                <button type="button" class="btn btn--ghost btn--sm" @click="nueva.sala = ''">Cancelar</button>
              </div>
            </form>
            <form v-else-if="prep.sala === s.id" class="sala__nueva" @submit.prevent="guardarPreparar">
              <p class="sala__paso"><strong>Paso 2 · ¿Qué uso en esta entrevista?</strong></p>
              <div class="sala__intro">
                <p class="sala__intro-titulo">
                  <strong>Tu presentación para esta entrevista</strong>
                  <span v-if="intro" class="muted"> · {{ palabrasIntro }} palabras{{ prep.introTocada || salaPrep?.entrevista?.presentacionAMano ? ' · editada a mano' : '' }}</span>
                </p>
                <p v-if="escribiendoIntro || prep.rehaciendo" class="muted sala__nota">Escribiendo tu presentación según el puesto…</p>
                <p v-else-if="!intro" class="muted sala__nota">
                  Sin descripción del puesto: usa tu presentación de siempre.
                </p>
                <textarea
                  v-if="intro || prep.introTocada"
                  v-model="intro"
                  class="input sala__descripcion"
                  maxlength="3000"
                  rows="6"
                />
                <button
                  v-if="salaPrep?.entrevista?.conDescripcion"
                  type="button"
                  class="btn btn--ghost btn--sm"
                  :disabled="prep.rehaciendo || escribiendoIntro"
                  @click="rehacerIntro"
                >
                  Rehacer
                </button>
              </div>
              <div class="sala__modos">
                <label><input v-model="prep.modo" type="radio" value="github" /> Proyectos de GitHub</label>
                <label><input v-model="prep.modo" type="radio" value="ninguno" /> Sin proyectos de GitHub</label>
              </div>
              <template v-if="prep.modo === 'github'">
                <p v-if="eligiendo" class="muted sala__nota">Eligiendo proyectos según la descripción…</p>
                <p v-else-if="!prep.tocado && elegidos.length" class="muted sala__nota">
                  Elegidos según la descripción del puesto. Marca o desmarca para cambiarlos.
                </p>
                <p v-else-if="!elegidos.length" class="muted sala__nota">
                  Marca los proyectos que quieres que mencione, en orden de importancia.
                </p>
                <ul class="sala__proyectos">
                  <li v-for="p in ordenCatalogo" :key="p.id">
                    <label>
                      <input type="checkbox" :checked="elegidos.includes(p.id)" @change="alternar(p.id)" />
                      <span>
                        <strong>{{ p.titulo.split(':')[0] }}</strong>
                        <span v-if="elegidos.includes(p.id)" class="sala__orden">#{{ elegidos.indexOf(p.id) + 1 }}</span>
                        <span class="muted"> · {{ p.anios }}</span>
                        <a
                          v-for="r in p.repos"
                          :key="r"
                          :href="`https://github.com/${r}`"
                          target="_blank"
                          rel="noopener"
                          class="sala__repo"
                          @click.stop
                        >{{ r }}</a>
                        <small class="muted sala__resumen">{{ p.resumen }}</small>
                      </span>
                    </label>
                  </li>
                </ul>
              </template>
              <textarea
                v-model="prep.experiencia"
                class="input sala__descripcion"
                maxlength="8000"
                placeholder="Experiencia adicional para esta entrevista (opcional). Ej.: diseñé PCBs de 4 capas en KiCad para drivers de motor… Solo hechos reales: el copiloto la usa primero."
              />
              <div class="sala__botones">
                <button type="submit" class="btn btn--sm" :disabled="prep.guardando">
                  {{ prep.guardando ? 'Guardando…' : 'Listo' }}
                </button>
                <button type="button" class="btn btn--ghost btn--sm" @click="prep.sala = ''">Cerrar</button>
              </div>
            </form>
            <template v-else>
              <p class="sala__actual">
                <template v-if="s.entrevista">
                  <span class="muted">Entrevista:</span> <strong>{{ s.entrevista.titulo }}</strong>
                  <span v-if="s.entrevista.empresa" class="muted"> · {{ s.entrevista.empresa }}</span>
                  <span v-if="s.entrevista.conDescripcion" class="muted">
                    · {{ s.entrevista.conEnfoque ? 'adaptada al puesto' : 'leyendo el puesto…' }}
                  </span>
                  <span v-if="resumenProyectos(s.entrevista)" class="muted"> · {{ resumenProyectos(s.entrevista) }}</span>
                  <span v-if="s.entrevista.experiencia" class="muted"> · con experiencia pegada</span>
                  <span v-if="s.entrevista.presentacionLista" class="muted"> · presentación adaptada</span>
                </template>
                <span v-else class="muted">Sin entrevista: la primera pregunta crea una.</span>
              </p>
              <div class="sala__botones">
                <button type="button" class="btn btn--ghost btn--sm" @click="abrirNueva(s)">Nueva entrevista</button>
                <button
                  v-if="s.entrevista"
                  type="button"
                  class="btn btn--ghost btn--sm"
                  @click="abrirPreparar(s.id, s.entrevista)"
                >
                  Presentación, proyectos y experiencia
                </button>
                <button v-if="s.entrevista" type="button" class="btn btn--ghost btn--sm" @click="terminar(s)">
                  Terminar
                </button>
                <RouterLink
                  :to="{ name: 'admin-entrevista-historial', query: { sala: s.id } }"
                  class="btn btn--ghost btn--sm"
                >
                  Entrevistas
                </RouterLink>
              </div>
            </template>
          </div>

          <div class="sala__pantallas" @click.stop>
            <span class="muted">Pantallas:</span>
            <button v-for="p in ['1', '2', '3']" :key="p" type="button" class="btn btn--ghost btn--sm" @click="abrir(s, p)">
              {{ p }}
            </button>
          </div>
        </article>
      </li>
    </ul>

    <div v-else-if="conectado" class="ent-salas__vacio card">
      <p><strong>Nadie está escuchando.</strong></p>
      <p class="muted">
        Corre <code>python escuchar.py</code> en la carpeta <code>interviewer</code> de tu PC y aquí aparece su sala.
      </p>
    </div>
  </section>
</template>

<style scoped>
.ent-salas__cabeza {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.ent-salas__cabeza h2 {
  margin-right: auto;
}

.ent-salas__estado {
  font-size: 0.85rem;
  color: var(--muted);
}

.ent-salas__estado--ok {
  color: #2e9e5b;
}

.ent-salas__error {
  color: var(--extremo);
}

.ent-salas__lista {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
}

.sala {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
  padding: 18px;
  cursor: pointer;
  opacity: 0.7;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.sala:hover,
.sala:focus-visible {
  transform: translateY(-2px);
  border-color: var(--accent);
}

.sala--escuchando {
  opacity: 1;
  border-color: var(--extremo);
}

.sala__arriba {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sala__pensando {
  font-size: 0.8rem;
  color: var(--accent);
}

.sala__nombre {
  margin: 4px 0 0;
  font-size: 1.3rem;
  word-break: break-word;
}

.sala__desde {
  margin: 0;
  font-size: 0.85rem;
}

.sala__oye {
  margin: 6px 0 0;
  font-style: italic;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sala__titular {
  margin: 0;
  font-weight: 600;
  color: var(--accent);
}

.sala__entrevista {
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border, rgba(127, 127, 127, 0.25));
  cursor: default;
}

.sala__actual {
  margin: 0 0 8px;
  font-size: 0.9rem;
}

.sala__nueva {
  display: grid;
  gap: 6px;
}

.sala__descripcion {
  min-height: 110px;
  resize: vertical;
  font: inherit;
  font-size: 0.85rem;
}

.sala__paso {
  margin: 0;
  font-size: 0.9rem;
}

.sala__intro {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.sala__intro textarea {
  width: 100%;
}

.sala__intro-titulo {
  margin: 0;
  font-size: 0.85rem;
}

.sala__modos {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 0.85rem;
}

.sala__nota {
  margin: 0;
  font-size: 0.8rem;
}

.sala__proyectos {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 260px;
  overflow-y: auto;
  display: grid;
  gap: 6px;
  font-size: 0.85rem;
}

.sala__proyectos label {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  cursor: pointer;
}

.sala__proyectos input {
  margin-top: 3px;
}

.sala__orden {
  margin-left: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.sala__repo {
  margin-left: 6px;
  font-size: 0.75rem;
}

.sala__resumen {
  display: block;
  line-height: 1.3;
}

.sala__botones {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sala__pantallas {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
  padding-top: 10px;
  font-size: 0.85rem;
}

.ent-salas__vacio {
  padding: 24px;
}

.ent-salas__vacio p {
  margin: 0 0 6px;
}
</style>
