<script setup>
/** What is going on with a person of the office, live. A visitor's view has fewer fields: what is missing is not shown. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Bitacora from './Bitacora.vue'
import { colorRol, COLUMNAS, queHace } from '../../data/oficina'

const props = defineProps({
  agente: { type: Object, required: true },
  proyecto: { type: Object, required: true },
  /** What the whole office is doing, in one line */
  estado: { type: String, required: true },
  /** Its cards can be opened (admin): emits `abrir` with the card */
  abrible: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir', 'cerrar'])

const dialogo = ref(null)
const ahora = ref(Date.now())
let reloj
onMounted(() => {
  dialogo.value.showModal()
  reloj = setInterval(() => (ahora.value = Date.now()), 10_000)
})
onBeforeUnmount(() => clearInterval(reloj))

const tareas = computed(() => props.proyecto.tareas)
const actual = computed(() => tareas.value.find((t) => t.id === props.agente.tareaId) ?? null)
const suyas = computed(() => tareas.value.filter((t) => t.rol === props.agente.rol && t !== actual.value))
const columna = (t) => (t.bloqueada ? 'Necesita ayuda' : COLUMNAS.find((c) => c.clave === t.columna)?.nombre)

const tiempo = computed(() => {
  if (!props.agente.desde) return ''
  const min = Math.floor((ahora.value - Date.parse(props.agente.desde)) / 60_000)
  if (min < 1) return 'desde hace un momento'
  return min < 60 ? `desde hace ${min} min` : `desde hace ${Math.floor(min / 60)} h ${min % 60} min`
})

/** Why someone has nothing to do */
const espera = computed(() => {
  if (props.agente.estado !== 'libre') return ''
  const { fase, pausa } = props.proyecto
  if (fase !== 'trabajando' || pausa) return `En la oficina: ${props.estado}`
  const faltan = (t) => t.depende.map((d) => tareas.value.find((x) => x.id === d)).filter((x) => x && x.columna !== 'listo')
  const pendiente = suyas.value.find((t) => ['por_hacer', 'con_cambios'].includes(t.columna))
  if (pendiente) {
    const antes = faltan(pendiente).map((t) => `#${t.numero}`)
    return antes.length ? `Para empezar la #${pendiente.numero} falta terminar: ${antes.join(', ')}` : `Sigue con la #${pendiente.numero} en cuanto haya lugar`
  }
  return suyas.value.some((t) => t.columna !== 'listo') ? 'Su trabajo está en revisión' : 'Por ahora no tiene nada pendiente'
})

// Only the admin's view has these
const experto = computed(() => props.proyecto.propuesta?.evaluadores?.find((e) => e.clave === props.agente.rol) ?? null)
const opinion = computed(() => props.proyecto.propuesta?.opiniones?.filter((o) => o.rol === props.agente.rol).sort((a, b) => b.vuelta - a.vuelta)[0] ?? null)
const registro = computed(() => props.proyecto.registro.filter((r) => r.rol === props.agente.rol).map((r) => ({ ...r, rol: null })))
</script>

<template>
  <dialog ref="dialogo" class="agente" aria-labelledby="agente-titulo" @close="emit('cerrar')" @click.self="dialogo.close()">
    <div class="agente__cuerpo">
      <header :style="{ '--rol': colorRol(proyecto.agentes, agente.rol) }">
        <span class="agente__color" aria-hidden="true" />
        <h2 id="agente-titulo">{{ agente.nombre }}</h2>
        <button type="button" class="btn btn--ghost btn--sm" @click="dialogo.close()">Cerrar</button>
      </header>

      <section class="ahora">
        <p role="status"><strong>{{ queHace(agente) }}</strong></p>
        <p v-if="tiempo" class="muted chico">En esta tarea {{ tiempo }}</p>
        <p v-if="espera">{{ espera }}</p>
        <code v-if="agente.detalle">{{ agente.detalle }}</code>
      </section>

      <section v-if="actual">
        <h3>Su tarjeta</h3>
        <button v-if="abrible" type="button" class="tarjeta" @click="emit('abrir', actual)"><span>#{{ actual.numero }} {{ actual.titulo }}</span><span class="muted">{{ columna(actual) }}</span></button>
        <p v-else class="tarjeta"><span>#{{ actual.numero }} {{ actual.titulo }}</span><span class="muted">{{ columna(actual) }}</span></p>
      </section>

      <section v-if="experto || opinion">
        <h3>Su opinión del diseño</h3>
        <p v-if="experto?.enfoque" class="muted">{{ experto.enfoque }}</p>
        <template v-if="opinion">
          <p v-if="opinion.nota">{{ opinion.nota }}</p>
          <ul v-if="opinion.puntos.length">
            <li v-for="(x, i) in opinion.puntos" :key="i">{{ x.resumen || x.texto || x }}</li>
          </ul>
        </template>
        <p v-else>Todavía no la da.</p>
      </section>

      <section v-if="suyas.length">
        <h3>{{ actual ? 'Sus otras tarjetas' : 'Sus tarjetas' }}</h3>
        <ul class="tarjetas">
          <li v-for="t in suyas" :key="t.id">
            <button v-if="abrible" type="button" class="tarjeta" @click="emit('abrir', t)"><span>#{{ t.numero }} {{ t.titulo }}</span><span class="muted">{{ columna(t) }}</span></button>
            <p v-else class="tarjeta"><span>#{{ t.numero }} {{ t.titulo }}</span><span class="muted">{{ columna(t) }}</span></p>
          </li>
        </ul>
      </section>

      <section>
        <h3>Lo último que hizo</h3>
        <Bitacora v-if="registro.length" :registro="registro" :maximo="8" />
        <p v-else class="muted">Nada reciente.</p>
      </section>
    </div>
  </dialog>
</template>

<style scoped>
.agente {
  width: min(560px, calc(100% - 24px));
  max-height: 86vh;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg);
  color: var(--text);
}

.agente::backdrop {
  background: rgb(0 0 0 / 0.45);
}

.agente__cuerpo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  padding: 20px;
}

.agente :is(h2, h3, p) {
  margin: 0;
  overflow-wrap: anywhere;
}

.agente h3 {
  margin-bottom: 8px;
  font: 700 1rem var(--font-body);
}

header {
  display: flex;
  align-items: center;
  gap: 10px;
}

header h2 {
  flex: 1;
  font-size: 1.35rem;
}

.agente__color {
  flex: none;
  width: 18px;
  height: 18px;
  border: 2px solid #1c1c1c;
  border-radius: 50%;
  background: var(--rol);
}

.ahora {
  display: grid;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.ahora code {
  color: var(--muted);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.chico {
  font-size: 0.88rem;
}

.agente section > ul:not(.tarjetas) {
  margin: 8px 0 0;
  padding-left: 20px;
}

.tarjetas {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tarjeta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
}

button.tarjeta {
  cursor: pointer;
}

button.tarjeta:hover {
  border-color: var(--accent);
}

.tarjeta .muted {
  flex: none;
  font-size: 0.88rem;
}
</style>
