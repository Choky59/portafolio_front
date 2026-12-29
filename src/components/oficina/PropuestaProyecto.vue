<script setup>
/**
 * Admin: the proposal the team made, to see it, comment on it and approve it before anything is built.
 * The page was written by an agent, so it lives at the API's address and runs isolated (sandbox): it
 * never reaches this site's session. The same link can be sent to a client.
 */
import { computed, ref } from 'vue'
import { BASE } from '../../api/client'
import { nombreRol } from '../../data/oficina'
import Adjuntos from './Adjuntos.vue'

const props = defineProps({
  propuesta: { type: Object, required: true },
  agentes: { type: Array, required: true },
  proyectoId: { type: String, required: true },
  adjuntos: { type: Array, default: () => [] },
  /** Waiting for a decision; if not, it is only shown */
  porAprobar: { type: Boolean, default: false },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})

const url = computed(() => new URL(`${BASE}/oficina/propuestas/${props.propuesta.llave}`, location.href).href)
const opinaron = computed(() => props.propuesta.opiniones.filter((o) => o.nota || o.puntos.length))
const celular = ref(false)
const comentario = ref('')
const enviando = ref(false)
const subiendo = ref(false)
const copiado = ref('')

async function decidir(orden) {
  enviando.value = true
  const r = await props.accion(orden)
  enviando.value = false
  if (r.ok) comentario.value = ''
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(url.value)
    copiado.value = 'Enlace copiado: quien lo tenga puede ver la propuesta'
  } catch {
    copiado.value = url.value
  }
}
</script>

<template>
  <section class="card propuesta" aria-labelledby="propuesta-titulo">
    <h2 id="propuesta-titulo">{{ porAprobar ? 'Mira la propuesta' : 'La propuesta' }}</h2>
    <p v-if="propuesta.nota" class="nota">{{ propuesta.nota }}</p>

    <div class="barra">
      <div class="botones" role="group" aria-label="Verla como en">
        <button type="button" class="btn btn--sm" :class="{ 'btn--ghost': celular }" :aria-pressed="!celular" @click="celular = false">Computadora</button>
        <button type="button" class="btn btn--sm" :class="{ 'btn--ghost': !celular }" :aria-pressed="celular" @click="celular = true">Celular</button>
      </div>
      <div class="botones">
        <a class="btn btn--ghost btn--sm" :href="url" target="_blank" rel="noopener">Ver en grande</a>
        <a class="btn btn--ghost btn--sm" :href="`${url}?descargar=1`">Descargar</a>
        <button type="button" class="btn btn--ghost btn--sm" @click="copiar">Copiar enlace</button>
      </div>
    </div>
    <p class="muted aviso" role="status">{{ copiado }}</p>

    <iframe :key="propuesta.version" :src="`${url}?v=${propuesta.version}`" :class="{ celular }" title="Propuesta del proyecto" sandbox="allow-scripts allow-modals" referrerpolicy="no-referrer" />

    <template v-if="porAprobar">
      <form class="decidir" @submit.prevent="decidir({ tipo: 'propuesta:cambios', texto: comentario })">
        <div class="field">
          <label for="propuesta-comentario">¿Qué le cambiarías?</label>
          <textarea
            id="propuesta-comentario"
            v-model="comentario"
            class="input"
            rows="3"
            maxlength="6000"
            placeholder="Con tus palabras, de la idea en general: me gusta esto, quita aquello, falta…"
          />
        </div>
        <Adjuntos v-model:subiendo="subiendo" :proyecto-id="proyectoId" :adjuntos="adjuntos" para="para la propuesta" :accion="accion" />
        <div class="botones">
          <button type="button" class="btn" :disabled="enviando || subiendo || !!comentario.trim()" @click="decidir({ tipo: 'propuesta:aprobar' })">Me gusta, a construir</button>
          <button class="btn btn--ghost" :disabled="enviando || subiendo || !comentario.trim()">Pedir cambios</button>
        </div>
      </form>
    </template>

    <details v-if="opinaron.length">
      <summary>Lo que opinó el equipo antes de mostrártela</summary>
      <ul class="opiniones">
        <li v-for="o in opinaron" :key="o.rol">
          <strong>{{ nombreRol(agentes, o.rol) }}</strong> {{ o.nota }}
          <ul v-if="o.puntos.length">
            <li v-for="x in o.puntos" :key="x.texto">{{ x.resumen }}</li>
          </ul>
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.propuesta {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding: 20px;
}

.propuesta h2,
.propuesta p {
  margin: 0;
}

.nota {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.barra {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px;
}

.botones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.aviso {
  font-size: 0.88rem;
  overflow-wrap: anywhere;
}

.aviso:empty {
  display: none;
}

iframe {
  width: 100%;
  height: min(82vh, 820px);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: #fff;
}

iframe.celular {
  justify-self: center;
  width: min(390px, 100%);
}

.decidir {
  display: grid;
  gap: 12px;
}

.decidir .field {
  margin: 0;
}

summary {
  cursor: pointer;
}

.opiniones {
  display: grid;
  gap: 10px;
  padding: 0;
  list-style: none;
}
</style>
