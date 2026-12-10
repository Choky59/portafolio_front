<script setup>
/**
 * Copiloto de entrevistas: one past (or current) interview. Each question heard, what the copilot
 * said, and a feedback note for each; the feedback received for the whole interview, its notes,
 * and its title, company and role. "Continuar" makes it the current one of its PC again.
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  actualizarEntrevista,
  borrarEntrevista,
  borrarPregunta,
  notaDePregunta,
  obtenerEntrevista,
} from '../../api/entrevistas'
import { mensajeError } from '../../api/client'
import { useSession } from '../../composables/useSession'
import { conectarEntrevista } from '../../composables/useEntrevista'

const TIPOS = {
  intro: 'Presentación',
  behavioral: 'Experiencia (STAR)',
  hypothetical: 'Hipotética',
  tradeoff: 'Trade-off',
  definition: 'Definición',
  followup: 'Seguimiento',
}

const route = useRoute()
const router = useRouter()
const { token } = useSession()

const entrevista = ref(null)
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const guardando = ref(false)
const form = reactive({ titulo: '', empresa: '', puesto: '', descripcion: '', notas: '', retroalimentacion: '' })
// The note being written for each question (saved when leaving the box)
const notas = reactive({})

const cambiado = computed(
  () => entrevista.value && Object.keys(form).some((k) => form[k] !== (entrevista.value[k] ?? '')),
)

let ctl = null
async function cargar() {
  ctl?.abort()
  ctl = new AbortController()
  cargando.value = true
  error.value = ''
  try {
    const e = await obtenerEntrevista(route.params.id, ctl.signal)
    entrevista.value = e
    Object.keys(form).forEach((k) => (form[k] = e[k] ?? ''))
    e.lista.forEach((p) => (notas[p.id] = p.nota))
  } catch (e) {
    if (e?.name !== 'AbortError') error.value = mensajeError(e)
  } finally {
    cargando.value = false
  }
}
watch(() => route.params.id, cargar, { immediate: true })

function avisar(t) {
  aviso.value = t
  setTimeout(() => aviso.value === t && (aviso.value = ''), 2500)
}

async function guardar(extra = {}) {
  guardando.value = true
  error.value = ''
  try {
    const { lista } = entrevista.value
    entrevista.value = { ...(await actualizarEntrevista(entrevista.value.id, { ...form, ...extra })), lista }
    Object.keys(form).forEach((k) => (form[k] = entrevista.value[k] ?? ''))
    avisar('Guardado')
  } catch (e) {
    error.value = mensajeError(e)
  } finally {
    guardando.value = false
  }
}

async function guardarNota(p) {
  if ((notas[p.id] ?? '') === p.nota) return
  try {
    const r = await notaDePregunta(entrevista.value.id, p.id, notas[p.id] ?? '')
    p.nota = r.nota
    avisar('Nota guardada')
  } catch (e) {
    error.value = mensajeError(e)
  }
}

async function quitarPregunta(p) {
  if (!confirm('¿Borrar esta pregunta y su respuesta?')) return
  try {
    await borrarPregunta(entrevista.value.id, p.id)
    entrevista.value.lista = entrevista.value.lista.filter((x) => x.id !== p.id)
    entrevista.value.preguntas--
  } catch (e) {
    error.value = mensajeError(e)
  }
}

async function borrar() {
  if (!confirm(`¿Borrar “${entrevista.value.titulo}” con todas sus preguntas?`)) return
  try {
    await borrarEntrevista(entrevista.value.id)
    router.replace({ name: 'admin-entrevista-historial' })
  } catch (e) {
    error.value = mensajeError(e)
  }
}

// "Continuar": the copilot (another server) makes it its PC's current interview again
let socket = null
const continuando = ref(false)
function continuar() {
  continuando.value = true
  error.value = ''
  socket?.disconnect()
  socket = conectarEntrevista(token.value)
  const fallo = setTimeout(() => terminar('No hay conexión con el servidor del copiloto.'), 8000)
  function terminar(msg) {
    clearTimeout(fallo)
    socket?.disconnect()
    socket = null
    continuando.value = false
    if (msg) error.value = msg
  }
  socket.on('connect', () =>
    socket.emit('entrevista:usar', { sala: entrevista.value.sala, id: entrevista.value.id }, (r) => {
      if (!r?.ok) return terminar('El copiloto no pudo continuarla.')
      terminar()
      entrevista.value.estado = 'activa'
      entrevista.value.fin = null
      avisar(`Es la entrevista actual de ${entrevista.value.salaNombre}`)
    }),
  )
}
onBeforeUnmount(() => socket?.disconnect())

const fecha = (iso) =>
  new Date(iso).toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <section class="det">
    <RouterLink
      :to="{ name: 'admin-entrevista-historial', query: entrevista ? { sala: entrevista.sala } : {} }"
      class="muted det__volver"
    >
      ← Historial
    </RouterLink>

    <p v-if="cargando" class="muted">Cargando…</p>
    <p v-if="error" class="det__error">{{ error }}</p>

    <template v-if="entrevista">
      <header class="det__cabeza">
        <div>
          <div class="det__chips">
            <span v-if="entrevista.estado === 'activa'" class="badge-live">Activa</span>
            <span v-else class="chip">Terminada</span>
            <span class="chip">{{ entrevista.salaNombre }}</span>
          </div>
          <h2 class="det__titulo">{{ entrevista.titulo }}</h2>
          <p class="muted det__fecha">
            {{ fecha(entrevista.inicio) }} · {{ entrevista.preguntas }}
            {{ entrevista.preguntas === 1 ? 'pregunta' : 'preguntas' }}
          </p>
        </div>
        <div class="det__acciones">
          <button
            v-if="entrevista.estado === 'activa'"
            type="button"
            class="btn btn--ghost btn--sm"
            :disabled="guardando"
            @click="guardar({ estado: 'terminada' })"
          >
            Terminar
          </button>
          <button
            v-else-if="entrevista.sala !== 'anterior'"
            type="button"
            class="btn btn--ghost btn--sm"
            :disabled="continuando"
            :title="`El copiloto vuelve a guardar en esta entrevista lo que escuche en ${entrevista.salaNombre}`"
            @click="continuar"
          >
            {{ continuando ? 'Conectando…' : 'Continuar' }}
          </button>
          <button type="button" class="btn btn--danger btn--sm" @click="borrar">Borrar</button>
        </div>
      </header>
      <p v-if="aviso" class="det__aviso">{{ aviso }}</p>

      <form class="card det__form" @submit.prevent="guardar()">
        <div class="det__fila">
          <label class="field">
            <span>Título</span>
            <input v-model="form.titulo" class="input" maxlength="120" required />
          </label>
          <label class="field">
            <span>Empresa</span>
            <input v-model="form.empresa" class="input" maxlength="120" placeholder="Acme" />
          </label>
          <label class="field">
            <span>Puesto</span>
            <input v-model="form.puesto" class="input" maxlength="120" placeholder="Backend developer" />
          </label>
        </div>
        <label class="field">
          <span>Descripción del puesto</span>
          <textarea
            v-model="form.descripcion"
            class="input det__texto det__texto--grande"
            maxlength="15000"
            placeholder="Pega la oferta: el copiloto adapta las respuestas al rol."
          />
        </label>
        <div v-if="entrevista.enfoque" class="det__copiloto">
          <p class="muted det__copiloto-titulo">Cómo te presenta el copiloto para este puesto</p>
          <pre class="det__enfoque">{{ entrevista.enfoque }}</pre>
        </div>
        <p v-else-if="entrevista.descripcion" class="muted det__copiloto-titulo">
          El copiloto prepara el resumen del puesto en cuanto esté escuchando en {{ entrevista.salaNombre }}.
        </p>
        <label class="field">
          <span>Retroalimentación recibida</span>
          <textarea
            v-model="form.retroalimentacion"
            class="input det__texto det__texto--grande"
            maxlength="20000"
            placeholder="Pega aquí lo que te dijo el reclutador o el coach: qué salió bien y qué mejorar."
          />
        </label>
        <div v-if="entrevista.lecciones?.length" class="det__copiloto">
          <p class="muted det__copiloto-titulo">Lecciones que el copiloto aplica en tus próximas entrevistas</p>
          <ul class="det__lecciones">
            <li v-for="l in entrevista.lecciones" :key="l">{{ l }}</li>
          </ul>
        </div>
        <p v-else-if="entrevista.retroalimentacion" class="muted det__copiloto-titulo">
          El copiloto saca lecciones de esta retroalimentación en unos minutos.
        </p>
        <label class="field">
          <span>Mis notas</span>
          <textarea
            v-model="form.notas"
            class="input det__texto"
            maxlength="5000"
            placeholder="Cómo me sentí, quién entrevistó, qué practicar…"
          />
        </label>
        <button type="submit" class="btn btn--sm det__guardar" :disabled="guardando || !cambiado">
          {{ guardando ? 'Guardando…' : 'Guardar' }}
        </button>
      </form>

      <h3 class="det__subtitulo">Preguntas y respuestas</h3>
      <p v-if="!entrevista.lista.length" class="muted">Todavía no escuchó ninguna pregunta.</p>
      <ol class="det__lista">
        <li v-for="(p, i) in entrevista.lista" :key="p.id" class="card det__pregunta">
          <div class="det__pregunta-arriba">
            <span class="det__numero">{{ i + 1 }}</span>
            <span v-if="p.tipo" class="chip">{{ TIPOS[p.tipo] || p.tipo }}</span>
            <span class="muted det__hora">{{ hora(p.en) }} · {{ (p.ms / 1000).toFixed(1) }} s</span>
            <button type="button" class="btn btn--ghost btn--sm det__quitar" @click="quitarPregunta(p)">Borrar</button>
          </div>
          <p class="det__oido">“{{ p.pregunta }}”</p>
          <p class="det__dicho">{{ p.texto || '(sin respuesta)' }}</p>
          <p v-if="p.ejemplo" class="muted det__ejemplo">
            {{ p.ejemplo.proyecto === 'illustrative' ? 'Ejemplo ilustrativo' : 'Ejemplo' }}<template
              v-if="p.ejemplo.proyecto !== 'illustrative'"
            >
              (<strong>{{ p.ejemplo.proyecto }}</strong>)</template
            >: {{ p.ejemplo.frase }}
          </p>
          <label class="field det__nota">
            <span class="muted">Retroalimentación de esta respuesta</span>
            <textarea
              v-model="notas[p.id]"
              class="input det__texto"
              maxlength="5000"
              placeholder="Qué faltó, cómo decirlo mejor…"
              @blur="guardarNota(p)"
            />
          </label>
        </li>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.det__volver {
  font-size: 0.85rem;
  text-decoration: none;
}

.det__error {
  color: var(--extremo);
}

.det__aviso {
  color: #2e9e5b;
  margin: 0 0 8px;
}

.det__cabeza {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin: 8px 0 12px;
}

.det__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.det__titulo {
  margin: 8px 0 2px;
}

.det__fecha {
  margin: 0;
  font-size: 0.9rem;
}

.det__acciones {
  display: flex;
  gap: 6px;
}

.det__form {
  display: grid;
  gap: 4px;
  padding: 16px;
}

.det__fila {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.det__texto {
  min-height: 72px;
  resize: vertical;
  font: inherit;
}

.det__texto--grande {
  min-height: 140px;
}

.det__copiloto {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-left: 3px solid var(--accent);
  background: rgba(127, 127, 127, 0.08);
  border-radius: 6px;
}

.det__copiloto-titulo {
  margin: 0 0 6px;
  font-size: 0.85rem;
}

.det__enfoque {
  margin: 0;
  white-space: pre-wrap;
  font: inherit;
  font-size: 0.9rem;
}

.det__lecciones {
  margin: 0;
  padding-left: 18px;
}

.det__guardar {
  justify-self: start;
}

.det__subtitulo {
  margin: 24px 0 10px;
}

.det__lista {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 12px;
}

.det__pregunta {
  padding: 16px;
}

.det__pregunta-arriba {
  display: flex;
  align-items: center;
  gap: 8px;
}

.det__numero {
  font-weight: 700;
  color: var(--accent);
}

.det__hora {
  font-size: 0.8rem;
}

.det__quitar {
  margin-left: auto;
}

.det__oido {
  margin: 10px 0 6px;
  font-style: italic;
}

.det__dicho {
  margin: 0 0 6px;
  line-height: 1.5;
}

.det__ejemplo {
  margin: 0 0 6px;
  font-size: 0.9rem;
}

.det__nota {
  margin: 8px 0 0;
}
</style>
