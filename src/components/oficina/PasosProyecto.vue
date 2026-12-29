<script setup>
/** Where the project is, in four steps */
import { computed } from 'vue'

const props = defineProps({ fase: { type: String, required: true } })

const PASOS = [
  { nombre: 'Entender', fases: ['creando', 'entendiendo', 'por_responder'] },
  { nombre: 'Proponer', fases: ['propuesta', 'por_aprobar'] },
  { nombre: 'Construir', fases: ['planeando', 'trabajando', 'cerrando'] },
  { nombre: 'Entregar', fases: ['preparando', 'por_entregar', 'entregando', 'publicando'] },
]
const actual = computed(() => (props.fase === 'terminado' ? PASOS.length : PASOS.findIndex((p) => p.fases.includes(props.fase))))
</script>

<template>
  <ol v-if="actual >= 0" class="pasos" aria-label="Avance del proyecto">
    <li v-for="(p, i) in PASOS" :key="p.nombre" :class="{ hecho: i < actual }" :aria-current="i === actual ? 'step' : undefined">
      <span class="numero" aria-hidden="true">{{ i < actual ? '✓' : i + 1 }}</span>
      {{ p.nombre }}<span v-if="i < actual" class="visually-hidden"> (terminado)</span>
    </li>
  </ol>
</template>

<style scoped>
.pasos {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pasos li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding-top: 8px;
  border-top: 4px solid var(--border);
  color: var(--muted);
  font-size: 0.92rem;
}

.pasos li.hecho,
.pasos li[aria-current] {
  border-color: var(--accent);
  color: var(--text);
}

.pasos li[aria-current] {
  font-weight: 700;
}

.numero {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid currentColor;
  border-radius: 50%;
  font-size: 0.75rem;
}

.pasos li[aria-current] .numero {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
}

@media (max-width: 480px) {
  .pasos li {
    flex-direction: column;
    align-items: flex-start;
    font-size: 0.8rem;
  }
}
</style>
