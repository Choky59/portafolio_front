<script setup>
/** The office in 3D (src/three/escenas/oficina-ia.js) with a line about the chosen person. */
import { computed, ref, watch } from 'vue'
import ThreeCanvas from '../ThreeCanvas.vue'
import { colorRol, FASES, PAUSAS, queHace } from '../../data/oficina'

const props = defineProps({
  /** A project of the server's view, or null */
  proyecto: { type: Object, default: null },
  /** The agents' PC is connected to the server */
  conectado: { type: Boolean, default: false },
})

const elegido = ref(null)
watch(() => props.proyecto?.id, () => (elegido.value = null))

// The office is set up for its people: another team, another scene
const equipo = computed(() => (props.proyecto ? `${props.proyecto.id}:${props.proyecto.agentes.map((a) => a.rol + a.color + a.nombre).join()}` : ''))
const cargarEscena = () => import('../../three/escenas/oficina-ia.js')
const params = computed(() => ({
  proyecto: props.proyecto,
  elegido: elegido.value,
  onElegir: (rol) => (elegido.value = elegido.value === rol ? null : rol),
}))

const estado = computed(() => {
  const p = props.proyecto
  if (!p) return 'Día tranquilo: no hay proyectos'
  if (p.fase !== 'terminado' && !props.conectado) return 'La oficina está cerrada: su computadora no está conectada'
  return p.pausa ? PAUSAS[p.pausa] : FASES[p.fase]
})

const detalle = computed(() => {
  const agente = props.proyecto?.agentes.find((a) => a.rol === elegido.value)
  if (!agente) return null
  const tarea = props.proyecto.tareas.find((t) => t.id === agente.tareaId)
  return { color: colorRol(props.proyecto.agentes, agente.rol), nombre: agente.nombre, hace: queHace(agente), tarea: tarea ? `#${tarea.numero} ${tarea.titulo}` : '' }
})
</script>

<template>
  <div class="oficina">
    <div class="escena">
      <ThreeCanvas :key="equipo" :cargar="cargarEscena" :params="params" interactivo>
        <template #poster><div class="escena__poster" /></template>
      </ThreeCanvas>
      <p class="escena__estado" role="status">{{ estado }}</p>
    </div>
    <p class="detalle" aria-live="polite">
      <template v-if="detalle">
        <span class="detalle__color" :style="{ background: detalle.color }" aria-hidden="true" />
        <strong>{{ detalle.nombre }}</strong> · {{ detalle.hace }}<template v-if="detalle.tarea"> · {{ detalle.tarea }}</template>
      </template>
      <span v-else class="muted">Elige a una persona para ver en qué está.</span>
    </p>
  </div>
</template>

<style scoped>
.escena {
  position: relative;
  height: min(66vh, 600px);
  min-height: 380px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  /* The tags stack among themselves, never over the page's sticky bars */
  isolation: isolate;
  /* Paper white in both themes: the scene is a pencil drawing */
  background: #fbfaf6;
}

/* On phones the office is as wide as it fits: a tall box would only add empty paper */
@media (max-width: 720px) {
  .escena {
    height: 84vw;
    min-height: 300px;
  }
}

.escena__poster {
  width: 100%;
  height: 100%;
  background: #fbfaf6;
}

.escena__estado {
  position: absolute;
  z-index: 2;
  left: 12px;
  bottom: 12px;
  max-width: calc(100% - 24px);
  margin: 0;
  padding: 4px 12px;
  border: 2px solid #1c1c1c;
  border-radius: 999px;
  background: #fffdf7;
  color: #1c1c1c;
  font-size: 0.8rem;
  font-weight: 700;
}

.detalle {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 6px;
  min-height: 1.6em;
  margin: 10px 0 0;
  font-size: 0.95rem;
}

.detalle__color {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid #1c1c1c;
}

/* ---------- the tags over each person (src/three/oficina/capa.js) ---------- */
.escena :deep(.oficina-capa) {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.escena :deep(.oficina-tag) {
  position: absolute;
  left: 0;
  top: 0;
  display: grid;
  justify-items: center;
  padding: 2px 10px 3px;
  border: 2.5px solid #1c1c1c;
  border-radius: 12px;
  background: #fffdf7;
  color: #1c1c1c;
  font: 600 0.75rem/1.25 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  will-change: transform;
}

.escena :deep(.oficina-tag strong) {
  font-size: 0.8rem;
}

.escena :deep(.oficina-tag span:empty) {
  display: none;
}

.escena :deep(.oficina-tag[data-estado='trabajando']),
.escena :deep(.oficina-tag[aria-pressed='true']) {
  background: var(--rol);
}

.escena :deep(.oficina-tag[data-estado='bloqueado']) {
  background: #1c1c1c;
  color: #fff;
}

.escena :deep(.oficina-tag--habla) {
  background: #fff;
  border-width: 3px;
  border-radius: 16px 16px 16px 4px;
}

@media (max-width: 720px) {
  .escena :deep(.oficina-tag) {
    padding: 1px 6px 2px;
    border-width: 2px;
    border-radius: 9px;
    font-size: 0.62rem;
  }

  .escena :deep(.oficina-tag strong) {
    font-size: 0.66rem;
  }

  /* No room for the names of a group having coffee: they show when chosen */
  .escena :deep(.oficina-tag[data-estado='libre']:not([aria-pressed='true'], .oficina-tag--habla, :focus-visible)) {
    opacity: 0;
    pointer-events: none;
  }
}
</style>
