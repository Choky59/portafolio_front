<script setup>
/** Admin: everything about a card, to comment on it or unblock it. */
import { onMounted, ref } from 'vue'
import { COLUMNAS, nombreRol } from '../../data/oficina'

const props = defineProps({
  tarea: { type: Object, required: true },
  agentes: { type: Array, required: true },
  repo: { type: Object, default: null },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})
const emit = defineEmits(['cerrar'])

const dialogo = ref(null)
const texto = ref('')
const error = ref('')
const enviando = ref(false)
onMounted(() => dialogo.value.showModal())

const autor = (a) => (a === 'admin' ? 'Tú' : a === 'sistema' ? 'Sistema' : nombreRol(props.agentes, a))
const columna = () => COLUMNAS.find((c) => c.clave === props.tarea.columna)?.nombre

async function enviar(tipo) {
  enviando.value = true
  const r = await props.accion({ tipo, tareaId: props.tarea.id, texto: texto.value })
  enviando.value = false
  error.value = r.ok ? '' : r.error
  if (r.ok) texto.value = ''
}
</script>

<template>
  <dialog ref="dialogo" class="detalle" aria-labelledby="detalle-titulo" @close="emit('cerrar')" @click.self="dialogo.close()">
    <div class="detalle__cuerpo">
      <header>
        <p class="muted">#{{ tarea.numero }} · {{ nombreRol(agentes, tarea.rol) }} · {{ columna() }}<template v-if="tarea.revisa"> · la revisa {{ nombreRol(agentes, tarea.revisa) }}</template></p>
        <h2 id="detalle-titulo">{{ tarea.titulo }}</h2>
      </header>
      <p v-if="tarea.bloqueada" class="aviso"><strong>Necesita ayuda:</strong> {{ tarea.bloqueada }}</p>
      <p class="texto">{{ tarea.descripcion }}</p>
      <template v-if="tarea.criterios.length">
        <h3>Criterios de aceptación</h3>
        <ul>
          <li v-for="c in tarea.criterios" :key="c">{{ c }}</li>
        </ul>
      </template>
      <p v-if="repo && tarea.columna !== 'por_hacer'">
        <a :href="`${repo.url}/tree/tarea/${tarea.numero}`" target="_blank" rel="noopener">Ver la rama en GitHub</a>
      </p>
      <template v-if="tarea.notas.length">
        <h3>Notas</h3>
        <ul class="notas">
          <li v-for="(n, i) in tarea.notas" :key="i">
            <strong>{{ autor(n.autor) }}</strong>
            <p class="texto">{{ n.texto }}</p>
          </li>
        </ul>
      </template>
      <form v-if="tarea.columna !== 'listo'" @submit.prevent="enviar('comentar')">
        <div class="field">
          <label for="detalle-comentario">Comentario para el equipo</label>
          <textarea id="detalle-comentario" v-model="texto" class="input" rows="3" maxlength="4000" />
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="botones">
          <button v-if="tarea.bloqueada" type="button" class="btn btn--sm" :disabled="enviando" @click="enviar('desbloquear')">Desbloquear</button>
          <button v-else class="btn btn--sm" :disabled="enviando || !texto.trim()">Comentar</button>
          <button type="button" class="btn btn--ghost btn--sm" @click="dialogo.close()">Cerrar</button>
        </div>
      </form>
      <button v-else type="button" class="btn btn--ghost btn--sm" @click="dialogo.close()">Cerrar</button>
    </div>
  </dialog>
</template>

<style scoped>
.detalle {
  width: min(680px, calc(100% - 24px));
  max-height: 88vh;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg);
  color: var(--text);
}

.detalle::backdrop {
  background: rgb(0 0 0 / 0.55);
}

.detalle__cuerpo {
  padding: 22px;
}

.detalle h3 {
  font: 700 1rem var(--font-body);
}

.texto {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.aviso {
  padding: 10px 14px;
  border: 1px solid var(--extremo);
  border-radius: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.notas {
  padding: 0;
  list-style: none;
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
