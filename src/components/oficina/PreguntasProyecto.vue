<script setup>
/** Admin: what the project manager needs to know before planning. Nothing is required: empty means "you decide". */
import { computed, reactive, ref } from 'vue'

const props = defineProps({
  preguntas: { type: Array, required: true },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})

const OTRA = '__otra__'
const nuevas = computed(() => props.preguntas.filter((q) => q.respuesta === null))
const elegida = reactive({})
const escrita = reactive({})
const error = ref('')
const enviando = ref(false)

const respuesta = (q) => (q.opciones.length && elegida[q.id] !== OTRA ? (elegida[q.id] ?? '') : (escrita[q.id] ?? '').trim())

async function enviar() {
  enviando.value = true
  const r = await props.accion({ tipo: 'responder', respuestas: Object.fromEntries(nuevas.value.map((q) => [q.id, respuesta(q)])) })
  enviando.value = false
  error.value = r.ok ? '' : r.error
}
</script>

<template>
  <form class="card preguntas" aria-labelledby="preguntas-titulo" @submit.prevent="enviar">
    <div>
      <h2 id="preguntas-titulo">El project manager tiene {{ nuevas.length === 1 ? 'una pregunta' : `${nuevas.length} preguntas` }}</h2>
      <p class="muted">Con esto arma el equipo y te preparan una propuesta para ver. Lo que dejes sin contestar lo decide el equipo con su sugerencia.</p>
    </div>
    <template v-for="(q, i) in nuevas" :key="q.id">
      <fieldset v-if="q.opciones.length">
        <legend>{{ i + 1 }}. {{ q.pregunta }}</legend>
        <p v-if="q.ayuda" class="muted ayuda">{{ q.ayuda }}</p>
        <label v-for="o in q.opciones" :key="o" class="opcion"><input v-model="elegida[q.id]" type="radio" :name="q.id" :value="o" /> {{ o }}</label>
        <label class="opcion"><input v-model="elegida[q.id]" type="radio" :name="q.id" :value="OTRA" /> Otra respuesta</label>
        <input v-if="elegida[q.id] === OTRA" v-model="escrita[q.id]" class="input" :aria-label="`Tu respuesta: ${q.pregunta}`" maxlength="2000" />
        <label class="opcion">
          <input v-model="elegida[q.id]" type="radio" :name="q.id" value="" /> Decidan ustedes<span v-if="q.sugerencia" class="muted">&nbsp;({{ q.sugerencia }})</span>
        </label>
      </fieldset>
      <div v-else class="field">
        <label :for="`pregunta-${q.id}`">{{ i + 1 }}. {{ q.pregunta }}</label>
        <p v-if="q.ayuda" :id="`ayuda-${q.id}`" class="muted ayuda">{{ q.ayuda }}</p>
        <textarea :id="`pregunta-${q.id}`" v-model="escrita[q.id]" class="input" rows="2" maxlength="2000" :aria-describedby="q.ayuda ? `ayuda-${q.id}` : undefined" />
        <p v-if="q.sugerencia" class="muted ayuda">Si lo dejas vacío: {{ q.sugerencia }}</p>
      </div>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button class="btn" :disabled="enviando">Enviar respuestas</button>
  </form>
</template>

<style scoped>
.preguntas {
  display: grid;
  gap: 22px;
  justify-items: start;
  padding: 20px;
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
