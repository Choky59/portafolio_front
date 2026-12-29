<script setup>
/**
 * Admin: files for the team (a logo, a photo, a document), sent as soon as they are chosen. With a
 * question, they answer it; without one, they are the project's.
 */
import { computed, ref } from 'vue'
import { mensajeError, subirAdjunto } from '../../api/client'

const props = defineProps({
  proyectoId: { type: String, required: true },
  /** Every file of the project */
  adjuntos: { type: Array, default: () => [] },
  preguntaId: { type: String, default: null },
  /** What it is for, to whoever can't see where the button is */
  para: { type: String, required: true },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})
/** Files are on their way: whoever sends the form waits for them */
const subiendo = defineModel('subiendo', { type: Boolean, default: false })

const MAX_MB = 10
const suyos = computed(() => props.adjuntos.filter((a) => a.preguntaId === props.preguntaId))
const errores = ref([])
const entrada = ref(null)
const avance = ref('')
const peso = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

async function subir(archivo) {
  if (!archivo.size) return 'está vacío'
  if (archivo.size > MAX_MB * 1024 * 1024) return `pesa ${peso(archivo.size)}; el máximo es ${MAX_MB} MB`
  try {
    const { id, tamano } = await subirAdjunto(props.proyectoId, archivo)
    const r = await props.accion({ tipo: 'adjuntar', id, tamano, nombre: archivo.name, preguntaId: props.preguntaId })
    return r.ok ? '' : r.error
  } catch (err) {
    return err.key === 'ADJUNTOS_LLENO' ? 'ya no cabe: el máximo por proyecto es 20 archivos y 40 MB en total' : mensajeError(err)
  }
}

async function elegir() {
  const archivos = [...entrada.value.files]
  entrada.value.value = '' // the same file can be chosen again
  if (!archivos.length) return
  errores.value = []
  subiendo.value = true
  for (const archivo of archivos) {
    avance.value = `Subiendo ${archivo.name}…`
    const error = await subir(archivo)
    if (error) errores.value.push(`${archivo.name}: ${error}`)
  }
  avance.value = ''
  subiendo.value = false
}
</script>

<template>
  <div class="adjuntos">
    <ul v-if="suyos.length">
      <li v-for="a in suyos" :key="a.id">
        <span class="nombre">{{ a.nombre }}</span> <span class="muted">{{ peso(a.tamano) }}</span>
        <button type="button" class="btn btn--ghost btn--sm" :aria-label="`Quitar ${a.nombre}`" @click="accion({ tipo: 'quitar-adjunto', id: a.id })">Quitar</button>
      </li>
    </ul>
    <input ref="entrada" type="file" multiple hidden @change="elegir" />
    <button type="button" class="btn btn--ghost btn--sm" :disabled="subiendo" :aria-label="`Adjuntar archivo: ${para}`" @click="entrada.click()">
      {{ subiendo ? 'Subiendo…' : 'Adjuntar archivo' }}
    </button>
    <p class="muted" role="status">{{ avance }}</p>
    <p v-for="e in errores" :key="e" class="error" role="alert">{{ e }}</p>
  </div>
</template>

<style scoped>
.adjuntos {
  display: grid;
  gap: 6px;
  justify-items: start;
  width: 100%;
  min-width: 0;
  font-size: 0.92rem;
}

.adjuntos ul {
  display: grid;
  gap: 6px;
  max-width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.adjuntos li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.nombre {
  overflow-wrap: anywhere;
}

.adjuntos p {
  margin: 0;
  overflow-wrap: anywhere;
}

.adjuntos p:empty {
  display: none;
}

.error {
  color: var(--extremo);
}
</style>
