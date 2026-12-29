<script setup>
/** The Trello-like board. With `abrible`, each card is a button that emits `abrir(tarea)`. */
import { computed } from 'vue'
import { colorRol, COLUMNAS, nombreRol, queHace } from '../../data/oficina'

const props = defineProps({
  tareas: { type: Array, required: true },
  agentes: { type: Array, default: () => [] },
  abrible: { type: Boolean, default: false },
})
defineEmits(['abrir'])

const columnas = computed(() => COLUMNAS.map((c) => ({ ...c, tareas: props.tareas.filter((t) => t.columna === c.clave) })))

function pie(t) {
  if (t.bloqueada) return 'Necesita ayuda'
  const agente = props.agentes.find((a) => a.estado === 'trabajando' && a.tareaId === t.id)
  if (agente) return agente.rol === t.rol ? queHace(agente) : `${agente.nombre}: ${queHace(agente).toLowerCase()}`
  if (t.columna === 'por_hacer') {
    const faltan = props.tareas.filter((x) => t.depende.includes(x.id) && x.columna !== 'listo').map((x) => `#${x.numero}`)
    if (faltan.length) return `Espera a ${faltan.join(', ')}`
  }
  return ''
}
const activa = (t) => props.agentes.some((a) => a.estado === 'trabajando' && a.tareaId === t.id)
</script>

<template>
  <div class="tablero" tabindex="0" role="region" aria-label="Tablero de tarjetas">
    <section v-for="c in columnas" :key="c.clave" class="columna" :aria-label="c.nombre">
      <h3 class="columna__titulo">
        {{ c.nombre }} <span class="columna__cuenta">{{ c.tareas.length }}</span>
      </h3>
      <TransitionGroup name="tarjeta" tag="ul" class="columna__lista">
        <li v-for="t in c.tareas" :key="t.id">
          <component
            :is="abrible ? 'button' : 'div'"
            :type="abrible ? 'button' : undefined"
            class="tarjeta"
            :class="{ 'tarjeta--activa': activa(t), 'tarjeta--bloqueada': t.bloqueada }"
            :style="{ '--rol': colorRol(agentes, t.rol) }"
            @click="abrible && $emit('abrir', t)"
          >
            <span class="tarjeta__cabeza">
              <span class="tarjeta__rol">{{ nombreRol(agentes, t.rol) }}</span>
              <span class="muted">#{{ t.numero }}</span>
            </span>
            <span class="tarjeta__titulo">{{ t.titulo }}</span>
            <span v-if="pie(t)" class="tarjeta__pie">{{ pie(t) }}</span>
            <span v-if="t.rondas" class="tarjeta__rondas muted">Regresó {{ t.rondas }} {{ t.rondas === 1 ? 'vez' : 'veces' }}</span>
          </component>
        </li>
      </TransitionGroup>
    </section>
  </div>
</template>

<style scoped>
.tablero {
  display: grid;
  grid-template-columns: repeat(5, minmax(200px, 1fr));
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 8px;
  scroll-snap-type: x proximity;
}

/* Phones: one column at a time, with the next one peeking in */
@media (max-width: 720px) {
  .tablero {
    grid-template-columns: repeat(5, 74vw);
  }
}

.columna {
  scroll-snap-align: start;
  min-height: 160px;
  padding: 12px;
  border-radius: var(--radius);
  background: var(--surface);
}

.columna__titulo {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font: 700 0.95rem var(--font-body);
}

.columna__cuenta {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.columna__lista {
  position: relative;
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tarjeta {
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.9rem;
  line-height: 1.35;
  text-align: left;
}

button.tarjeta {
  cursor: pointer;
}

button.tarjeta:hover {
  border-color: var(--accent);
}

.tarjeta--activa {
  border-color: var(--rol);
  box-shadow: 0 0 0 1px var(--rol);
}

.tarjeta--bloqueada {
  border-color: var(--extremo);
}

.tarjeta__cabeza {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8rem;
}

.tarjeta__rol {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--rol);
  color: #1c1c1c;
  font-weight: 700;
}

.tarjeta__titulo {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.tarjeta__pie,
.tarjeta__rondas {
  font-size: 0.8rem;
}

.tarjeta-move,
.tarjeta-enter-active {
  transition: transform 0.35s ease, opacity 0.35s ease;
}

.tarjeta-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

@media (prefers-reduced-motion: reduce) {
  .tarjeta-move,
  .tarjeta-enter-active {
    transition: none;
  }
}
</style>
