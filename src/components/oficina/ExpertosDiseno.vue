<script setup>
/** Admin: what each invited expert said about the design, and how they must think from now on */
import { computed, reactive, ref } from 'vue'

const props = defineProps({
  propuesta: { type: Object, required: true },
  proyectoId: { type: String, required: true },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})

const expertos = computed(() => props.propuesta.evaluadores.map((e) => ({ ...e, opiniones: props.propuesta.opiniones.filter((o) => o.rol === e.clave).sort((a, b) => b.vuelta - a.vuelta) })))
const borrador = reactive({})
const guardando = ref('')
const guardado = ref('')
const escrito = (e) => borrador[e.clave] ?? e.indicacion

async function guardar(e) {
  guardando.value = e.clave
  const r = await props.accion({ tipo: 'evaluador', proyectoId: props.proyectoId, rol: e.clave, indicacion: escrito(e) })
  guardando.value = ''
  if (!r.ok) return
  delete borrador[e.clave]
  guardado.value = e.clave
}
const resultado = (o) => (o.puntos.length ? `pidió ${o.puntos.length === 1 ? '1 cambio' : `${o.puntos.length} cambios`}` : o.nota ? 'de acuerdo' : 'no pudo opinar')
</script>

<template>
  <section class="expertos" aria-labelledby="expertos-titulo">
    <h3 id="expertos-titulo">Los expertos que lo criticaron</h3>
    <p class="muted chico">Abre a cada uno para ver qué dijo y corregir cómo piensa. Sus imágenes están en el diseño, en «Expertos».</p>
    <details v-for="e in expertos" :key="e.clave">
      <summary><strong>{{ e.nombre }}</strong><span v-if="e.opiniones[0]" class="muted"> · {{ resultado(e.opiniones[0]) }}</span></summary>
      <div class="cuerpo">
        <p v-if="e.enfoque">{{ e.enfoque }}</p>
        <div v-for="o in e.opiniones" :key="o.vuelta">
          <h4>Revisión {{ o.vuelta }}: {{ resultado(o) }}</h4>
          <p v-if="o.nota">{{ o.nota }}</p>
          <ul v-if="o.puntos.length">
            <li v-for="(x, i) in o.puntos" :key="i">{{ x.resumen }} <span v-if="x.pantalla" class="muted">({{ x.pantalla }})</span></li>
          </ul>
          <p v-if="o.fuentes.length" class="chico">
            En qué se basó:
            <template v-for="(f, i) in o.fuentes" :key="f.url">{{ i ? ' · ' : '' }}<a :href="f.url" target="_blank" rel="noopener noreferrer">{{ f.titulo }}</a></template>
          </p>
        </div>
        <details>
          <summary>Las instrucciones que recibió (en inglés)</summary>
          <p class="chico mision">{{ e.mision }}</p>
        </details>
        <form class="field" @submit.prevent="guardar(e)">
          <label :for="`experto-${e.clave}`">¿Cómo quieres que piense?</label>
          <textarea :id="`experto-${e.clave}`" class="input" rows="3" maxlength="3000" :value="escrito(e)" placeholder="Por ejemplo: no quiero que parezca una clase; prefiero que aprendan jugando" @input="((borrador[e.clave] = $event.target.value), (guardado = ''))" />
          <div class="pie">
            <button class="btn btn--ghost" :disabled="guardando === e.clave || escrito(e) === e.indicacion">Guardar</button>
            <span class="muted chico" role="status">{{ guardado === e.clave ? 'Guardado. Lo aplica en su próxima revisión.' : 'Pesa más que sus instrucciones.' }}</span>
          </div>
        </form>
      </div>
    </details>
  </section>
</template>

<style scoped>
.expertos,
.cuerpo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.expertos :is(h3, h4, p, ul) {
  margin: 0;
  overflow-wrap: anywhere;
}

.expertos > details {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.cuerpo {
  padding-top: 10px;
}

.cuerpo h4 {
  font-size: 0.9rem;
}

.cuerpo ul {
  padding-left: 20px;
}

summary {
  cursor: pointer;
}

.chico {
  font-size: 0.88rem;
}

.mision {
  white-space: pre-wrap;
}

.field {
  margin: 0;
}

.pie {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  margin-top: 8px;
}
</style>
