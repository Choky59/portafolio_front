<script setup>
/**
 * Copiloto de entrevistas: one card per sala, i.e. per interviewer/escuchar.py running on a PC.
 * While it listens, the card says so and shows what it hears; tapping it opens the sala's screens
 * (/admin/entrevista/:sala, one phone per ?p=1·2·3).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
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
