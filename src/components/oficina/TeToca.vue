<script setup>
/** Admin: whether the office waits for them, and for what. With nothing pending, it says so too */
import { computed, ref } from 'vue'
import { FASES, PAUSAS } from '../../data/oficina'

const props = defineProps({
  /** The admin's view, whole: what waits can be in another project */
  estado: { type: Object, required: true },
  proyecto: { type: Object, required: true },
})
const emit = defineEmits(['atender', 'correo'])

const BOTONES = { preguntas: 'Contestar', propuesta: 'Ver la propuesta', entrega: 'Probar y decidir', ayuda: 'Abrir la tarjeta', error: 'Ver qué pasó' }

const pendientes = computed(() => props.estado.pendientes ?? [])
const calma = computed(() => {
  const { proyecto: p } = props
  if (p.fase === 'terminado') return 'Este proyecto está terminado.'
  if (!props.estado.conectado) return 'La computadora de los agentes está desconectada. Siguen cuando vuelva.'
  if (p.pausa === 'espera') return 'Este proyecto espera su turno. Para empezar con él, elige «Trabajar en este».'
  if (p.pausa === 'manual') return 'Este proyecto está en pausa. Elige «Reanudar» para que sigan.'
  if (p.pausa) return `${PAUSAS[p.pausa]}. Siguen solos.`
  return `No tienes que hacer nada. El equipo sigue: ${(FASES[p.fase] ?? 'trabajando').toLowerCase()}.`
})

const editando = ref(false)
const destino = ref('')
function editar() {
  destino.value = props.estado.correo.destino
  editando.value = true
}
function guardar() {
  emit('correo', destino.value)
  editando.value = false
}
</script>

<template>
  <section class="card toca" :class="{ espera: pendientes.length }" aria-labelledby="toca-titulo" aria-live="polite">
    <h2 id="toca-titulo">{{ pendientes.length ? 'Te toca a ti' : 'Nada pendiente para ti' }}</h2>
    <ul v-if="pendientes.length">
      <li v-for="x in pendientes" :key="x.clave">
        <div>
          <strong>{{ x.titulo }}</strong> <span class="muted">· {{ x.proyecto }}</span>
          <p>{{ x.que }}</p>
        </div>
        <button v-if="BOTONES[x.tipo]" type="button" class="btn btn--sm" @click="$emit('atender', x)">{{ BOTONES[x.tipo] }}</button>
      </li>
    </ul>
    <p v-else>{{ calma }}</p>
    <p v-if="estado.correo?.error" class="error" role="alert">No se pudo enviar el aviso a {{ estado.correo.destino }}: {{ estado.correo.error }}</p>
    <form v-if="estado.correo && (editando || !estado.correo.destino)" class="direccion" @submit.prevent="guardar">
      <label for="toca-correo">¿A qué correo te avisamos cuando te toque algo?</label>
      <input id="toca-correo" v-model="destino" class="input" type="email" autocomplete="email" maxlength="200" />
      <button class="btn btn--sm">Guardar</button>
    </form>
    <p v-else-if="estado.correo" class="muted correo">
      Cuando te toque algo, te avisamos a {{ estado.correo.destino }}. <button type="button" class="enlace" @click="editar">Cambiar</button>
    </p>
  </section>
</template>

<style scoped>
.toca {
  display: grid;
  gap: 10px;
  padding: 18px 20px;
}

.toca.espera {
  border: 2px solid var(--accent);
}

.toca p {
  margin: 0;
  overflow-wrap: anywhere;
}

.toca ul {
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.toca li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.toca li > div {
  flex: 1 1 280px;
}

.direccion {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.direccion label {
  flex-basis: 100%;
}

.direccion .input {
  flex: 1 1 220px;
  max-width: 340px;
}

.enlace {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.correo {
  font-size: 0.9rem;
}

.error {
  color: var(--extremo);
}
</style>
