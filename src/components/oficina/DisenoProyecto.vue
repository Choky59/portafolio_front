<script setup>
/**
 * Admin: the design of the project, which is seen and commented on in its own board, online in the
 * test site (/propuesta/diseno, portafolio_back/deploy/oficina/guiones/visor). Here it is decided:
 * send the comments to the team, ask the experts to criticize it again, or approve it so they build it.
 */
import { computed, ref } from 'vue'
import Adjuntos from './Adjuntos.vue'
import ExpertosDiseno from './ExpertosDiseno.vue'

const props = defineProps({
  propuesta: { type: Object, required: true },
  /** The test site, where the board is */
  prueba: { type: Object, default: null },
  agentes: { type: Array, required: true },
  proyectoId: { type: String, required: true },
  adjuntos: { type: Array, default: () => [] },
  /** (orden) => Promise<{ ok, error? }> */
  accion: { type: Function, required: true },
})

/** To share: only to see it and comment. The admin's own link also builds screens and shows the experts */
const url = computed(() => `${props.prueba?.url}/propuesta/diseno/#${props.propuesta.llave}`)
const propia = computed(() => `${url.value}.${props.propuesta.llaveDueno}`)
const nuevos = computed(() => props.propuesta.comentarios.filter((c) => c.estado === 'nuevo'))
const porPantalla = computed(() => [...new Set(nuevos.value.map((c) => c.pantalla))].map((id) => [id, nuevos.value.filter((c) => c.pantalla === id)]))
const hayCambios = computed(() => !!nuevos.value.length || !!comentario.value.trim())
const comentario = ref('')
const otros = ref(false)
const enviando = ref(false)
const subiendo = ref(false)
const copiado = ref('')

async function decidir(orden) {
  enviando.value = true
  const r = await props.accion(orden)
  enviando.value = false
  if (r.ok) comentario.value = ''
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(url.value)
    copiado.value = 'Enlace copiado: quien lo tenga puede ver el diseño y comentarlo'
  } catch {
    copiado.value = url.value
  }
}
</script>

<template>
  <section class="card diseno" aria-labelledby="diseno-titulo">
    <h2 id="diseno-titulo">Mira el diseño y coméntalo</h2>
    <p v-if="propuesta.nota" class="nota">{{ propuesta.nota }}</p>

    <template v-if="prueba?.publicado">
      <div class="botones">
        <a class="btn" :href="propia" target="_blank" rel="noopener">Abrir el diseño</a>
        <button type="button" class="btn btn--ghost" @click="copiar">Copiar enlace para comentar</button>
      </div>
      <p class="muted aviso" role="status">{{ copiado || 'Elige «Comentar» y toca lo que cambiarías; tus comentarios aparecen aquí. Con «Construir» una pantalla empieza a funcionar para que la pruebes, sin construir todo el proyecto.' }}</p>
    </template>
    <div v-else class="botones">
      <p class="error nota" role="alert">El diseño está hecho, pero no se pudo publicar: {{ prueba?.error }}</p>
      <button type="button" class="btn" :disabled="enviando" @click="decidir({ tipo: 'prueba' })">Intentar otra vez</button>
    </div>

    <section v-if="nuevos.length" aria-labelledby="diseno-comentarios">
      <h3 id="diseno-comentarios">Comentarios sin enviar ({{ nuevos.length }})</h3>
      <div v-for="[pantalla, suyos] in porPantalla" :key="pantalla">
        <h4>{{ pantalla }}</h4>
        <ul class="comentarios">
          <li v-for="c in suyos" :key="c.id">{{ c.texto }} <span v-if="c.autor" class="muted">· {{ c.autor }}</span></li>
        </ul>
      </div>
    </section>

    <form class="decidir" @submit.prevent="decidir({ tipo: 'propuesta:cambios', texto: comentario })">
      <div class="field">
        <label for="diseno-comentario">¿Algo del diseño en general?</label>
        <textarea id="diseno-comentario" v-model="comentario" class="input" rows="3" maxlength="6000" placeholder="El estilo, los colores, un flujo que falta…" />
      </div>
      <Adjuntos v-model:subiendo="subiendo" :proyecto-id="proyectoId" :adjuntos="adjuntos" para="para el diseño" :accion="accion" />
      <div class="botones">
        <button class="btn" :class="{ 'btn--ghost': !hayCambios }" :disabled="enviando || subiendo || !hayCambios">
          {{ nuevos.length ? `Enviar ${nuevos.length === 1 ? 'el comentario' : `los ${nuevos.length} comentarios`} al equipo` : 'Pedir cambios' }}
        </button>
        <button type="button" class="btn" :class="{ 'btn--ghost': hayCambios }" :disabled="enviando || subiendo || !!comentario.trim() || !prueba?.publicado" @click="decidir({ tipo: 'propuesta:aprobar' })">
          {{ nuevos.length ? 'Aprobar y construir con estos comentarios' : 'Me gusta, a construir' }}
        </button>
      </div>
      <p class="muted aviso">Al pedir cambios, el equipo corrige el diseño y te lo vuelve a mostrar. Al aprobarlo, empiezan a construir.</p>
    </form>

    <ExpertosDiseno v-if="propuesta.evaluadores.length" :propuesta="propuesta" :proyecto-id="proyectoId" :accion="accion" />
    <form class="decidir" @submit.prevent="decidir({ tipo: 'propuesta:evaluar', texto: comentario, otros })">
      <label v-if="propuesta.evaluadores.length" class="casilla"><input v-model="otros" type="checkbox" /> Que el project manager elija otros expertos</label>
      <div class="botones"><button class="btn btn--ghost" :disabled="enviando || subiendo">Pedir otra revisión a los expertos</button></div>
      <p class="muted aviso">Critican el diseño otra vez, con tus comentarios y lo que escribiste arriba, y se corrige antes de que lo vuelvas a ver. Tarda más y gasta más de tu límite que pedir cambios.</p>
    </form>
  </section>
</template>

<style scoped>
.diseno {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding: 20px;
}

.diseno :is(h2, h3, h4, p) {
  margin: 0;
}

.diseno h4 {
  margin-top: 10px;
  font-size: 0.88rem;
}

.nota {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.botones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.aviso {
  font-size: 0.88rem;
  overflow-wrap: anywhere;
}

.error {
  color: var(--extremo);
}

.comentarios {
  margin: 4px 0 0;
  padding-left: 20px;
  overflow-wrap: anywhere;
}

.decidir {
  display: grid;
  gap: 12px;
}

.decidir .field {
  margin: 0;
}

.casilla {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
