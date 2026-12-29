<script setup>
/** "Oficina de agentes", for visitors: the office, the board and the latest news. It only watches. */
import { computed, ref } from 'vue'
import EstadoCarga from '../EstadoCarga.vue'
import EscenaOficina from '../oficina/EscenaOficina.vue'
import PasosProyecto from '../oficina/PasosProyecto.vue'
import Tablero from '../oficina/Tablero.vue'
import Bitacora from '../oficina/Bitacora.vue'
import { useOficina } from '../../composables/useOficina'

const { estado, conectado } = useOficina()
const elegido = ref(null)
const proyectos = computed(() => estado.value?.proyectos ?? [])
// The one chosen; if not, the one being worked on, or the newest
const proyecto = computed(
  () => proyectos.value.find((p) => p.id === elegido.value) ?? proyectos.value.find((p) => p.activo) ?? proyectos.value[0] ?? null
)
</script>

<template>
  <EstadoCarga v-if="!estado" texto="Abriendo la oficina…" />
  <div v-else class="oficina">
    <div v-if="proyectos.length > 1" class="field selector">
      <label for="oficina-proyecto">Proyecto</label>
      <select id="oficina-proyecto" class="input" :value="proyecto?.id" @change="elegido = $event.target.value">
        <option v-for="p in proyectos" :key="p.id" :value="p.id">{{ p.nombre }}</option>
      </select>
    </div>
    <h3 v-else-if="proyecto" class="nombre">{{ proyecto.nombre }}</h3>

    <PasosProyecto v-if="proyecto" :fase="proyecto.fase" />
    <p v-if="proyecto?.url" class="nombre"><a class="btn" :href="proyecto.url" target="_blank" rel="noopener">Abrir el proyecto</a></p>
    <EscenaOficina :proyecto="proyecto" :conectado="conectado && estado.conectado" />

    <template v-if="proyecto">
      <Tablero v-if="proyecto.tareas.length" :tareas="proyecto.tareas" :agentes="proyecto.agentes" />
      <section v-if="proyecto.registro.length" aria-labelledby="oficina-ultimo">
        <h3 id="oficina-ultimo">Lo último</h3>
        <Bitacora :registro="proyecto.registro" :agentes="proyecto.agentes" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.oficina {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}

.selector {
  max-width: 420px;
  margin: 0;
}

.nombre {
  margin: 0;
}
</style>
