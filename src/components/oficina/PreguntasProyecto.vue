<script setup>
/** Admin: the project manager's interview, by topic. Nothing is required: empty means "you decide". */
import { computed, reactive, ref, watch } from 'vue'
import Adjuntos from './Adjuntos.vue'

const props = defineProps({
  proyectoId: { type: String, required: true },
  preguntas: { type: Array, required: true },
  adjuntos: { type: Array, default: () => [] },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})

const nuevas = computed(() => props.preguntas.filter((q) => q.respuesta === null))
/** [{ tema, preguntas: [{ q, n }] }], in the order they were asked */
const temas = computed(() => {
  const grupos = new Map()
  nuevas.value.forEach((q, i) => grupos.set(q.tema ?? '', [...(grupos.get(q.tema ?? '') ?? []), { q, n: i + 1 }]))
  return [...grupos].map(([tema, preguntas]) => ({ tema, preguntas }))
})

// A long form: what is written survives closing the page
const LLAVE = `oficina-respuestas-${props.proyectoId}`
function borrador() {
  try {
    return JSON.parse(localStorage.getItem(LLAVE)) ?? {}
  } catch {
    return {}
  }
}
const datos = reactive({ elegida: {}, escrita: {}, extra: '', ...borrador() })
// A draft may have an option that isn't there (an older version of this form)
for (const q of props.preguntas) if (!q.opciones.includes(datos.elegida[q.id])) delete datos.elegida[q.id]
watch(datos, () => {
  try {
    localStorage.setItem(LLAVE, JSON.stringify(datos))
  } catch {
    // without storage it only lives on the page
  }
})

const error = ref('')
const enviando = ref(false)
/** The option, what was written, or both */
const respuesta = (q) => [datos.elegida[q.id], datos.escrita[q.id]?.trim()].filter(Boolean).join('. ')
const contestadas = computed(() => nuevas.value.filter((q) => respuesta(q) || props.adjuntos.some((a) => a.preguntaId === q.id)).length)
/** By question ("" is the extra one): a file still on its way must not be left out */
const subiendo = reactive({})
const esperar = computed(() => enviando.value || Object.values(subiendo).some(Boolean))

async function enviar(mas) {
  enviando.value = true
  const respuestas = Object.fromEntries(nuevas.value.map((q) => [q.id, respuesta(q)]))
  const r = await props.accion({ tipo: 'responder', respuestas, extra: datos.extra, mas })
  enviando.value = false
  error.value = r.ok ? '' : r.error
  if (r.ok) localStorage.removeItem(LLAVE)
}
</script>

<template>
  <form class="card preguntas" aria-labelledby="preguntas-titulo" @submit.prevent="enviar(false)">
    <div>
      <h2 id="preguntas-titulo">El equipo espera tus respuestas</h2>
      <p class="muted">
        El project manager tiene {{ nuevas.length === 1 ? 'una pregunta' : `${nuevas.length} preguntas` }} para entender lo que quieres. Lo que dejes sin contestar lo decide el equipo con su sugerencia.
      </p>
    </div>
    <section v-for="g in temas" :key="g.tema" class="tema">
      <h3 v-if="g.tema">{{ g.tema }}</h3>
      <template v-for="{ q, n } in g.preguntas" :key="q.id">
        <fieldset v-if="q.opciones.length">
          <legend>{{ n }}. {{ q.pregunta }}</legend>
          <p v-if="q.ayuda" class="muted ayuda">{{ q.ayuda }}</p>
          <label v-for="o in q.opciones" :key="o" class="opcion"><input v-model="datos.elegida[q.id]" type="radio" :name="q.id" :value="o" /> {{ o }}</label>
          <label class="opcion"><input v-model="datos.elegida[q.id]" type="radio" :name="q.id" :value="undefined" /> Ninguna de estas</label>
          <textarea
            v-model="datos.escrita[q.id]"
            class="input"
            rows="2"
            maxlength="2000"
            :aria-label="`Escribe tu respuesta: ${q.pregunta}`"
            placeholder="Escribe tu respuesta o agrega detalles"
          />
          <Adjuntos v-model:subiendo="subiendo[q.id]" :proyecto-id="proyectoId" :adjuntos="adjuntos" :pregunta-id="q.id" :para="q.pregunta" :accion="accion" />
          <p v-if="q.sugerencia" class="muted ayuda">Si no contestas: {{ q.sugerencia }}</p>
        </fieldset>
        <div v-else class="field">
          <label :for="`pregunta-${q.id}`">{{ n }}. {{ q.pregunta }}</label>
          <p v-if="q.ayuda" :id="`ayuda-${q.id}`" class="muted ayuda">{{ q.ayuda }}</p>
          <textarea :id="`pregunta-${q.id}`" v-model="datos.escrita[q.id]" class="input" rows="2" maxlength="2000" :aria-describedby="q.ayuda ? `ayuda-${q.id}` : undefined" />
          <Adjuntos v-model:subiendo="subiendo[q.id]" :proyecto-id="proyectoId" :adjuntos="adjuntos" :pregunta-id="q.id" :para="q.pregunta" :accion="accion" />
          <p v-if="q.sugerencia" class="muted ayuda">Si lo dejas vacío: {{ q.sugerencia }}</p>
        </div>
      </template>
    </section>
    <div class="field">
      <label for="pregunta-extra">¿Algo más que debamos saber?</label>
      <textarea id="pregunta-extra" v-model="datos.extra" class="input" rows="3" maxlength="4000" placeholder="Lo que nadie te preguntó y es importante" />
      <Adjuntos v-model:subiendo="subiendo['']" :proyecto-id="proyectoId" :adjuntos="adjuntos" para="para todo el proyecto" :accion="accion" />
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="botones">
      <button class="btn" :disabled="esperar">Enviar y empezar</button>
      <button type="button" class="btn btn--ghost" :disabled="esperar" @click="enviar(true)">Enviar y que me pregunten más</button>
      <span class="muted">{{ contestadas }} de {{ nuevas.length }} contestadas</span>
    </div>
  </form>
</template>

<style scoped>
.preguntas {
  display: grid;
  gap: 22px;
  justify-items: start;
  padding: 20px;
}

.tema {
  display: grid;
  gap: 18px;
  justify-items: start;
  width: 100%;
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.tema h3 {
  margin: 0;
}

.botones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.preguntas h2 {
  margin: 0 0 6px;
}

.preguntas p {
  margin: 0;
}

.field,
fieldset {
  width: 100%;
  margin: 0;
}

fieldset {
  display: grid;
  gap: 8px;
  justify-items: start;
  min-width: 0;
  padding: 0;
  border: 0;
}

legend,
.field label {
  margin-bottom: 4px;
  font-weight: 600;
}

.ayuda {
  font-size: 0.9rem;
}

.field .input {
  margin: 6px 0;
}

.opcion {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.error {
  color: var(--extremo);
}
</style>
