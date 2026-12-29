<script setup>
/** Admin: the project manager's plan, to change it before approving it. */
import { ref, watch } from 'vue'
import { ROLES_TAREA } from '../../data/oficina'

const props = defineProps({
  tareas: { type: Array, required: true },
  resumen: { type: String, default: '' },
  accion: { type: Function, required: true },
})

const filas = ref([])
const error = ref('')
const enviando = ref(false)
let siguiente = 1

/** The server's cards as plan rows: keys and dependencies by row. Done cards are not in the plan */
function copiar() {
  const nuevas = props.tareas.filter((t) => t.columna !== 'listo')
  filas.value = nuevas.map((t) => ({
    clave: t.id,
    rol: t.rol,
    titulo: t.titulo,
    descripcion: t.descripcion,
    criterios: t.criterios.join('\n'),
    depende: [...t.depende],
  }))
}
// Only when the plan itself changes: every news from the server brings new objects
watch(() => props.tareas.map((t) => t.id).join(), copiar, { immediate: true })

function agregar() {
  filas.value.push({ clave: `n${siguiente++}`, rol: 'backend', titulo: '', descripcion: '', criterios: '', depende: [] })
}
function quitar(fila) {
  filas.value = filas.value.filter((f) => f !== fila)
  for (const f of filas.value) f.depende = f.depende.filter((d) => d !== fila.clave)
}

async function aprobar() {
  enviando.value = true
  const tareas = filas.value.map((f) => ({ ...f, criterios: f.criterios.split('\n').map((c) => c.trim()).filter(Boolean) }))
  let r = await props.accion({ tipo: 'plan:guardar', tareas })
  if (r.ok) r = await props.accion({ tipo: 'plan:aprobar' })
  enviando.value = false
  error.value = r.ok ? '' : r.error
}
</script>

<template>
  <section class="card plan" aria-labelledby="plan-titulo">
    <h2 id="plan-titulo">Revisa el plan</h2>
    <p v-if="resumen" class="resumen">{{ resumen }}</p>
    <ol class="filas">
      <li v-for="(f, i) in filas" :key="f.clave">
        <details class="fila" :open="!f.titulo">
          <summary>
            <span class="fila__rol" :style="{ background: `var(--rol-${f.rol})` }">{{ ROLES_TAREA.find((r) => r.clave === f.rol)?.nombre }}</span>
            {{ f.titulo || 'Tarjeta nueva' }}
          </summary>
          <div class="fila__campos">
            <div class="field">
              <label :for="`plan-t-${i}`">Título</label>
              <input :id="`plan-t-${i}`" v-model="f.titulo" class="input" maxlength="100" />
            </div>
            <div class="field">
              <label :for="`plan-r-${i}`">Quién la hace</label>
              <select :id="`plan-r-${i}`" v-model="f.rol" class="input">
                <option v-for="r in ROLES_TAREA" :key="r.clave" :value="r.clave">{{ r.nombre }}</option>
              </select>
            </div>
            <div class="field">
              <label :for="`plan-d-${i}`">Descripción</label>
              <textarea :id="`plan-d-${i}`" v-model="f.descripcion" class="input" rows="4" />
            </div>
            <div class="field">
              <label :for="`plan-c-${i}`">Criterios de aceptación, uno por línea</label>
              <textarea :id="`plan-c-${i}`" v-model="f.criterios" class="input" rows="3" />
            </div>
            <fieldset v-if="filas.length > 1">
              <legend>Empieza después de</legend>
              <label v-for="o in filas.filter((x) => x !== f)" :key="o.clave" class="opcion">
                <input v-model="f.depende" type="checkbox" :value="o.clave" /> {{ o.titulo || 'Tarjeta nueva' }}
              </label>
            </fieldset>
            <button type="button" class="btn btn--danger btn--sm" @click="quitar(f)">Quitar tarjeta</button>
          </div>
        </details>
      </li>
    </ol>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="botones">
      <button type="button" class="btn" :disabled="enviando || !filas.length" @click="aprobar">Aprobar plan</button>
      <button type="button" class="btn btn--ghost" @click="agregar">Agregar tarjeta</button>
    </div>
  </section>
</template>

<style scoped>
.plan {
  padding: 20px;
}

.resumen {
  white-space: pre-wrap;
}

.filas {
  display: grid;
  gap: 8px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
}

.fila {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
}

.fila summary {
  padding: 10px 14px;
  font-weight: 600;
  cursor: pointer;
}

.fila__rol {
  display: inline-block;
  margin: 0 6px;
  padding: 0 8px;
  border-radius: 999px;
  color: #1c1c1c;
  font-size: 0.8rem;
}

.fila__campos {
  padding: 4px 14px 14px;
}

fieldset {
  margin: 0 0 14px;
  padding: 0;
  border: 0;
}

legend {
  font-weight: 600;
  font-size: 0.9rem;
}

.opcion {
  display: block;
  padding: 4px 0;
}

.error {
  color: var(--extremo);
}

.botones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
