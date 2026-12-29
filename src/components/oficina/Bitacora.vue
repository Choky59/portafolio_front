<script setup>
/** What happened lately, newest first. `detalle` (admin only) opens under its line. */
import { computed } from 'vue'
import { nombreRol } from '../../data/oficina'

const props = defineProps({
  registro: { type: Array, required: true },
  agentes: { type: Array, default: () => [] },
  maximo: { type: Number, default: 8 },
})
const lineas = computed(() => props.registro.slice(-props.maximo).reverse())
const quien = (rol) => (rol === 'admin' ? 'Jorge' : nombreRol(props.agentes, rol))
const hora = (iso) => new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <ol class="bitacora">
    <li v-for="l in lineas" :key="l.en + l.texto">
      <time class="muted" :datetime="l.en">{{ hora(l.en) }}</time>
      <div>
        <strong v-if="l.rol">{{ quien(l.rol) }}: </strong>{{ l.texto }}
        <details v-if="l.detalle">
          <summary>Ver detalle</summary>
          <pre>{{ l.detalle }}</pre>
        </details>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.bitacora {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.92rem;
}

.bitacora li {
  display: grid;
  grid-template-columns: 9.5em minmax(0, 1fr);
  gap: 10px;
}

@media (max-width: 520px) {
  .bitacora li {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}

pre {
  margin: 6px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8rem;
}
</style>
