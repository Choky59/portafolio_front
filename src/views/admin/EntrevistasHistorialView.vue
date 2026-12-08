<script setup>
/**
 * Copiloto de entrevistas: every interview it listened to, newest first (one PC can have many).
 * ?sala= shows only one PC's. Each one opens its questions, answers and feedback.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listarEntrevistas, borrarEntrevista } from '../../api/entrevistas'
import { mensajeError } from '../../api/client'

const POR_PAGINA = 30

const route = useRoute()
const router = useRouter()

const entrevistas = ref([])
const total = ref(0)
const cargando = ref(false)
const error = ref('')
const sala = computed(() => String(route.query.sala || ''))
// The PCs seen so far, for the filter (the list without filter has them all)
const salas = ref([])

let ctl = null
async function cargar(mas = false) {
  ctl?.abort()
  ctl = new AbortController()
  cargando.value = true
  error.value = ''
  try {
    const r = await listarEntrevistas(
      { sala: sala.value, limite: POR_PAGINA, saltar: mas ? entrevistas.value.length : 0 },
      ctl.signal,
    )
    entrevistas.value = mas ? [...entrevistas.value, ...r.entrevistas] : r.entrevistas
    total.value = r.total
    for (const e of r.entrevistas) {
      if (!salas.value.some((s) => s.id === e.sala)) salas.value.push({ id: e.sala, nombre: e.salaNombre })
    }
  } catch (e) {
    if (e?.name !== 'AbortError') error.value = mensajeError(e)
  } finally {
    cargando.value = false
  }
}
watch(sala, () => cargar(), { immediate: true })

function filtrar(ev) {
  router.replace({ query: ev.target.value ? { sala: ev.target.value } : {} })
}

async function borrar(e) {
  if (!confirm(`¿Borrar “${e.titulo}” y sus ${e.preguntas} preguntas?`)) return
  try {
    await borrarEntrevista(e.id)
    entrevistas.value = entrevistas.value.filter((x) => x.id !== e.id)
    total.value--
  } catch (err) {
    error.value = mensajeError(err)
  }
}

const fecha = (iso) =>
  new Date(iso).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function duracion(e) {
  if (!e.fin) return ''
  const min = Math.round((new Date(e.fin) - new Date(e.inicio)) / 60000)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}
</script>

<template>
  <section>
    <header class="hist__cabeza">
      <div>
        <RouterLink :to="{ name: 'admin-entrevista' }" class="muted hist__volver">← Salas</RouterLink>
        <h2>Historial de entrevistas</h2>
      </div>
      <label class="field hist__filtro">
        <span class="muted">Computadora</span>
        <select class="input" :value="sala" @change="filtrar">
          <option value="">Todas</option>
          <option v-for="s in salas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          <option v-if="sala && !salas.some((s) => s.id === sala)" :value="sala">{{ sala }}</option>
        </select>
      </label>
    </header>

    <p v-if="error" class="hist__error">{{ error }}</p>

    <ul v-if="entrevistas.length" class="hist__lista">
      <li v-for="e in entrevistas" :key="e.id" class="card hist__item">
        <RouterLink :to="{ name: 'admin-entrevista-detalle', params: { id: e.id } }" class="hist__enlace">
          <div class="hist__arriba">
            <span v-if="e.estado === 'activa'" class="badge-live">Activa</span>
            <span class="chip">{{ e.salaNombre }}</span>
            <span v-if="e.retroalimentacion" class="chip">Con retroalimentación</span>
          </div>
          <h3 class="hist__titulo">{{ e.titulo }}</h3>
          <p v-if="e.empresa || e.puesto" class="hist__empresa">{{ [e.empresa, e.puesto].filter(Boolean).join(' · ') }}</p>
          <p class="muted hist__meta">
            {{ fecha(e.inicio) }} · {{ e.preguntas }} {{ e.preguntas === 1 ? 'pregunta' : 'preguntas' }}
            <template v-if="duracion(e)"> · {{ duracion(e) }}</template>
          </p>
        </RouterLink>
        <button type="button" class="btn btn--ghost btn--sm hist__borrar" @click="borrar(e)">Borrar</button>
      </li>
    </ul>

    <p v-else-if="!cargando && !error" class="card hist__vacio">
      Todavía no hay entrevistas{{ sala ? ' en esta computadora' : '' }}. Se crean solas cuando el copiloto escucha la
      primera pregunta, o desde la tarjeta de la sala con “Nueva entrevista”.
    </p>

    <p v-if="cargando" class="muted">Cargando…</p>
    <button
      v-else-if="entrevistas.length < total"
      type="button"
      class="btn btn--ghost hist__mas"
      @click="cargar(true)"
    >
      Ver más ({{ total - entrevistas.length }})
    </button>
  </section>
</template>

<style scoped>
.hist__cabeza {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.hist__cabeza h2 {
  margin: 4px 0 0;
}

.hist__volver {
  font-size: 0.85rem;
  text-decoration: none;
}

.hist__filtro {
  min-width: 200px;
  margin: 0;
}

.hist__error {
  color: var(--extremo);
}

.hist__lista {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 12px;
}

.hist__item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
}

.hist__enlace {
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.hist__arriba {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.hist__titulo {
  margin: 8px 0 2px;
  font-size: 1.15rem;
}

.hist__empresa {
  margin: 0;
  font-weight: 600;
}

.hist__meta {
  margin: 4px 0 0;
  font-size: 0.85rem;
}

.hist__vacio {
  padding: 20px;
}

.hist__mas {
  margin-top: 12px;
}
</style>
