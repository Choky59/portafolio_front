<script setup>
/**
 * Proyecto #4, the admin side of the office: create a project (it gets its own repository), approve
 * the proposal and the delivery, pause it, and see what each agent does in detail.
 */
import { computed, nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EstadoCarga from '../../components/EstadoCarga.vue'
import Adjuntos from '../../components/oficina/Adjuntos.vue'
import Bitacora from '../../components/oficina/Bitacora.vue'
import DetalleTarea from '../../components/oficina/DetalleTarea.vue'
import DisenoProyecto from '../../components/oficina/DisenoProyecto.vue'
import PreguntasProyecto from '../../components/oficina/PreguntasProyecto.vue'
import PasosProyecto from '../../components/oficina/PasosProyecto.vue'
import PropuestaProyecto from '../../components/oficina/PropuestaProyecto.vue'
import TeToca from '../../components/oficina/TeToca.vue'
import EscenaOficina from '../../components/oficina/EscenaOficina.vue'
import Tablero from '../../components/oficina/Tablero.vue'
import { useOficina } from '../../composables/useOficina'
import { useSession } from '../../composables/useSession'
import { FASES, PAUSAS, queHace } from '../../data/oficina'

const router = useRouter()
const { token, cerrar } = useSession()
const { estado, conectado, accion } = useOficina({
  sesion: token.value,
  async alPerderSesion() {
    await cerrar()
    router.replace({ name: 'login', query: { redirect: '/admin/oficina' } })
  },
})

// The emails link to their project
const elegido = ref(useRoute().query.proyecto ?? null)
const proyectos = computed(() => estado.value?.proyectos ?? [])
const proyecto = computed(
  () => proyectos.value.find((p) => p.id === elegido.value) ?? proyectos.value.find((p) => p.activo) ?? proyectos.value[0] ?? null
)
const trabajando = computed(() => proyecto.value?.agentes.filter((a) => a.estado === 'trabajando') ?? [])

const error = ref('')
/** An order about the project on screen */
async function ordenar(orden) {
  const r = await accion({ proyectoId: proyecto.value?.id, ...orden })
  error.value = r.ok ? '' : r.error
  return r
}

const nuevo = reactive({ abierto: false, nombre: '', objetivo: '', privado: true, visible: true, enviando: false, error: '' })
async function crear() {
  nuevo.enviando = true
  const { nombre, objetivo, privado, visible } = nuevo
  const r = await accion({ tipo: 'crear', nombre, objetivo, privado, visible })
  nuevo.enviando = false
  nuevo.error = r.ok ? '' : r.error
  if (!r.ok) return
  elegido.value = r.proyectoId
  Object.assign(nuevo, { abierto: false, nombre: '', objetivo: '', privado: true, visible: true })
}

const cambios = ref('')
const subiendo = ref(false)
async function pedirCambios() {
  if ((await ordenar({ tipo: 'entrega:cambios', texto: cambios.value })).ok) cambios.value = ''
}

async function rehacerDiseno() {
  if ((await ordenar({ tipo: 'propuesta:rehacer', texto: cambios.value })).ok) cambios.value = ''
}

const quitando = ref(false)
async function quitar() {
  quitando.value = false
  await ordenar({ tipo: 'quitar' })
}

/** Takes the admin to what waits for them */
async function atender(pendiente) {
  if (pendiente.proyectoId) elegido.value = pendiente.proyectoId
  if (pendiente.tareaId) {
    abierta.value = pendiente.tareaId
    return
  }
  await nextTick()
  const destino = document.getElementById('por-decidir')
  destino?.scrollIntoView({ block: 'start' })
  destino?.focus({ preventScroll: true })
}

const viendo = ref(false)
const recargar = () => location.reload()
const abierta = ref(null)
const tarea = computed(() => proyecto.value?.tareas.find((t) => t.id === abierta.value) ?? null)
const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <section class="oficina" aria-labelledby="oficina-titulo">
    <header class="barra">
      <h2 id="oficina-titulo">Oficina</h2>
      <button type="button" class="btn" :aria-expanded="nuevo.abierto" @click="nuevo.abierto = !nuevo.abierto">Nuevo proyecto</button>
    </header>

    <form v-if="nuevo.abierto" class="card nuevo" @submit.prevent="crear">
      <div class="field">
        <label for="nuevo-nombre">Nombre</label>
        <input id="nuevo-nombre" v-model="nuevo.nombre" class="input" required minlength="3" maxlength="80" placeholder="Juego de carros" />
      </div>
      <div class="field">
        <label for="nuevo-objetivo">Qué quieres construir</label>
        <textarea id="nuevo-objetivo" v-model="nuevo.objetivo" class="input" rows="6" required minlength="20" maxlength="8000" aria-describedby="nuevo-ayuda" />
        <p id="nuevo-ayuda" class="muted ayuda">
          Cuéntalo como se lo explicarías a una persona: qué es, para quién y qué debe lograr. El project manager te preguntará lo que falte y el equipo te mostrará el diseño de todas las pantallas antes de construir.
        </p>
      </div>
      <label class="opcion"><input v-model="nuevo.privado" type="checkbox" /> Repositorio privado en GitHub</label>
      <label class="opcion"><input v-model="nuevo.visible" type="checkbox" /> Mostrarlo en el portafolio (nombre, tarjetas y avance)</label>
      <p v-if="nuevo.error" class="error" role="alert">{{ nuevo.error }}</p>
      <div class="botones">
        <button class="btn" :disabled="nuevo.enviando">Crear proyecto</button>
        <button type="button" class="btn btn--ghost" @click="nuevo.abierto = false">Cancelar</button>
      </div>
    </form>

    <EstadoCarga v-if="!estado" texto="Abriendo la oficina…" />
    <template v-else>
      <p v-if="!conectado" class="aviso" role="status">Se perdió la conexión con el servidor. Reconectando…</p>
      <p v-else-if="!estado.conectado" class="aviso" role="status">
        La computadora de los agentes no está conectada. Lo que ordenes se hará cuando vuelva.
      </p>
      <div v-if="estado.freno" class="aviso" role="status">
        <p>
          <strong>{{ PAUSAS[estado.freno.motivo] }}.</strong>
          <template v-if="estado.freno.hasta"> Siguen a las {{ hora(estado.freno.hasta) }}.</template>
          {{ estado.freno.mensaje }}
        </p>
        <button type="button" class="btn btn--sm" @click="ordenar({ tipo: 'quitar-freno' })">Intentar ahora</button>
      </div>

      <TeToca v-if="proyectos.length" :estado="estado" :proyecto="proyecto" @atender="atender" @correo="ordenar({ tipo: 'correo', destino: $event })" />

      <p v-if="!proyectos.length && !nuevo.abierto" class="muted">Todavía no hay proyectos. Crea el primero: el project manager te preguntará lo que falte y el equipo te mostrará el diseño.</p>

      <template v-if="proyecto">
        <div class="barra">
          <div class="field selector">
            <label for="oficina-proyecto">Proyecto</label>
            <select id="oficina-proyecto" class="input" :value="proyecto.id" @change="elegido = $event.target.value">
              <option v-for="p in proyectos" :key="p.id" :value="p.id">{{ p.nombre }} · {{ FASES[p.fase] }}</option>
            </select>
          </div>
          <div class="botones">
            <template v-if="proyecto.fase !== 'terminado'">
              <button v-if="!proyecto.activo" type="button" class="btn btn--sm" @click="ordenar({ tipo: 'activar' })">Trabajar en este</button>
              <button v-else-if="proyecto.pausado" type="button" class="btn btn--sm" @click="ordenar({ tipo: 'reanudar' })">Reanudar</button>
              <button v-else type="button" class="btn btn--ghost btn--sm" @click="ordenar({ tipo: 'pausar' })">Pausar</button>
              <button v-if="trabajando.length" type="button" class="btn btn--danger btn--sm" @click="ordenar({ tipo: 'detener' })">Detener agentes</button>
            </template>
            <a v-if="proyecto.prueba?.publicado && proyecto.fase !== 'terminado'" class="btn btn--sm" :href="proyecto.prueba.url" target="_blank" rel="noopener">Ver el avance</a>
            <a v-if="proyecto.repo" class="btn btn--ghost btn--sm" :href="proyecto.repo.url" target="_blank" rel="noopener">Repositorio</a>
          </div>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-if="proyecto.prueba?.error && ['trabajando', 'cerrando'].includes(proyecto.fase)" class="error texto" role="status">El último avance no se pudo publicar; se intenta otra vez con la siguiente tarjeta. {{ proyecto.prueba.error }}</p>

        <div id="por-decidir" tabindex="-1" class="decidir">
        <div v-if="proyecto.fase === 'error'" class="aviso" role="status">
          <p class="texto"><strong>El proyecto se detuvo.</strong> {{ proyecto.error }}</p>
          <button type="button" class="btn btn--sm" @click="ordenar({ tipo: 'reintentar' })">Reintentar</button>
        </div>

        <!-- This page is older than the server: it wouldn't show what the project is waiting for -->
        <div v-if="!FASES[proyecto.fase]" class="aviso" role="alert">
          <p>Hay una versión nueva de la oficina. Recarga para ver qué sigue.</p>
          <button type="button" class="btn btn--sm" @click="recargar">Recargar</button>
        </div>

        <PasosProyecto :fase="proyecto.fase" />

        <PreguntasProyecto v-if="proyecto.fase === 'por_responder'" :key="proyecto.id" :proyecto-id="proyecto.id" :preguntas="proyecto.preguntas" :adjuntos="proyecto.adjuntos" :accion="ordenar" />

        <DisenoProyecto
          v-if="proyecto.fase === 'por_aprobar' && proyecto.propuesta.tablero"
          :key="proyecto.id"
          :propuesta="proyecto.propuesta"
          :prueba="proyecto.prueba"
          :agentes="proyecto.agentes"
          :proyecto-id="proyecto.id"
          :adjuntos="proyecto.adjuntos"
          :accion="ordenar"
        />
        <!-- From before the board: a single page -->
        <PropuestaProyecto
          v-else-if="proyecto.fase === 'por_aprobar'"
          :key="proyecto.id"
          :propuesta="proyecto.propuesta"
          :agentes="proyecto.agentes"
          :proyecto-id="proyecto.id"
          :adjuntos="proyecto.adjuntos"
          :accion="ordenar"
          por-aprobar
        />

        <section v-if="proyecto.fase === 'por_entregar'" class="card nuevo" aria-labelledby="entrega-titulo">
          <h2 id="entrega-titulo">Prueba el proyecto</h2>
          <template v-if="proyecto.prueba?.publicado">
            <p class="ayuda">Es la versión de prueba, con sus propios datos: puedes usarla sin miedo. Todavía no es la definitiva.</p>
            <a class="btn" :href="proyecto.prueba.url" target="_blank" rel="noopener">Abrir la versión de prueba</a>
            <details>
              <summary>Clave del dueño para probar</summary>
              <p class="muted ayuda">Solo hace falta si la página la pide.</p>
              <code class="clave">{{ proyecto.prueba.clave }}</code>
            </details>
          </template>
          <template v-else>
            <p class="error texto" role="alert">La versión de prueba no se pudo publicar: {{ proyecto.prueba?.error }}</p>
            <button type="button" class="btn" @click="ordenar({ tipo: 'prueba' })">Intentar otra vez</button>
          </template>
          <template v-if="proyecto.pruebas?.length">
            <h3>Qué probar</h3>
            <ol class="pruebas">
              <li v-for="paso in proyecto.pruebas" :key="paso">{{ paso }}</li>
            </ol>
          </template>
          <h3>Qué se construyó</h3>
          <p class="texto">{{ proyecto.resumenEntrega }}</p>
          <p v-if="proyecto.repo">
            <a :href="`${proyecto.repo.url}/tree/desarrollo`" target="_blank" rel="noopener">Ver el código en GitHub</a>
          </p>
          <h3>¿Está bien?</h3>
          <p class="ayuda">Al aprobar, todo pasa a la rama main y se publica en su dirección definitiva.</p>
          <button type="button" class="btn" @click="ordenar({ tipo: 'entrega:aprobar' })">Aprobar y publicar</button>
          <form class="cambios" @submit.prevent="pedirCambios">
            <div class="field">
              <label for="entrega-cambios">O pide cambios</label>
              <textarea id="entrega-cambios" v-model="cambios" class="input" rows="3" maxlength="6000" />
            </div>
            <Adjuntos v-model:subiendo="subiendo" :proyecto-id="proyecto.id" :adjuntos="proyecto.adjuntos" para="para los cambios" :accion="ordenar" />
            <div class="botones">
              <button class="btn btn--ghost btn--sm" :disabled="subiendo || !cambios.trim()">Pedir cambios</button>
              <button type="button" class="btn btn--ghost btn--sm" :disabled="subiendo || !cambios.trim()" @click="rehacerDiseno">Rehacer el diseño</button>
            </div>
            <p class="muted ayuda">«Pedir cambios» corrige lo que ya hay. «Rehacer el diseño» prepara pantallas nuevas, te las muestra para comentarlas y después las construye; lo que ya funciona se conserva.</p>
          </form>
        </section>

        </div>

        <section v-if="proyecto.fase === 'terminado'" class="card nuevo" aria-labelledby="sitio-titulo">
          <h2 id="sitio-titulo">{{ proyecto.sitio?.publicado ? 'Tu proyecto está en línea' : 'Publícalo en internet' }}</h2>
          <p v-if="proyecto.sitio?.error" class="error texto" role="alert">No se pudo publicar: {{ proyecto.sitio.error }}</p>
          <template v-if="proyecto.sitio?.publicado">
            <p class="texto"><a :href="proyecto.sitio.url" target="_blank" rel="noopener">{{ proyecto.sitio.url }}</a></p>
            <details>
              <summary>Clave del dueño</summary>
              <p class="muted ayuda">Abre lo que la página guarda solo para el dueño, si lo tiene. Quien la tenga puede ver y cambiar esos datos.</p>
              <code class="clave">{{ proyecto.sitio.clave }}</code>
            </details>
          </template>
          <p v-else class="muted ayuda">Tendrá su propia dirección y su propia base de datos.</p>
          <button type="button" class="btn" :class="{ 'btn--ghost btn--sm': proyecto.sitio?.publicado }" @click="ordenar({ tipo: 'publicar' })">
            {{ proyecto.sitio?.publicado ? 'Publicar otra vez' : 'Publicar' }}
          </button>
        </section>

        <EscenaOficina :proyecto="proyecto" :conectado="conectado && estado.conectado" abrible @abrir="abierta = $event.id" />

        <ul v-if="trabajando.length" class="turnos">
          <li v-for="a in trabajando" :key="a.rol">
            <strong>{{ a.nombre }}</strong> · {{ queHace(a) }} desde las {{ hora(a.desde) }}
            <code v-if="a.detalle">{{ a.detalle }}</code>
          </li>
        </ul>

        <Tablero v-if="proyecto.tareas.length" :tareas="proyecto.tareas" :agentes="proyecto.agentes" abrible @abrir="abierta = $event.id" />

        <!-- Approved: at hand, without loading it until it is asked for -->
        <p v-if="proyecto.propuesta?.tablero && proyecto.propuesta.planeada && proyecto.prueba?.publicado">
          <a :href="`${proyecto.prueba.url}/propuesta/diseno/#${proyecto.propuesta.llave}`" target="_blank" rel="noopener">Ver el diseño aprobado</a>
        </p>
        <div v-else-if="proyecto.propuesta?.version && !proyecto.propuesta.tablero && !['propuesta', 'por_aprobar'].includes(proyecto.fase)">
          <button type="button" class="btn btn--ghost btn--sm" :aria-expanded="viendo" @click="viendo = !viendo">{{ viendo ? 'Ocultar la propuesta' : 'Ver la propuesta aprobada' }}</button>
          <PropuestaProyecto v-if="viendo" :key="proyecto.id" class="aprobada" :proyecto-id="proyecto.id" :propuesta="proyecto.propuesta" :agentes="proyecto.agentes" :accion="ordenar" />
        </div>

        <section aria-labelledby="oficina-bitacora">
          <h3 id="oficina-bitacora">Bitácora</h3>
          <Bitacora :registro="proyecto.registro" :agentes="proyecto.agentes" :maximo="40" />
        </section>

        <footer class="pie">
          <label class="opcion">
            <input type="checkbox" :checked="proyecto.visible" @change="ordenar({ tipo: 'visible', visible: $event.target.checked })" /> Mostrarlo en el portafolio
          </label>
          <span class="muted">Turnos de hoy: {{ estado.turnosHoy }}</span>
          <button v-if="!quitando" type="button" class="btn btn--danger btn--sm" @click="quitando = true">Quitar de la oficina</button>
          <span v-else class="botones">
            Se borra el tablero; el repositorio, la página y sus datos se quedan.
            <button type="button" class="btn btn--danger btn--sm" @click="quitar">Sí, quitar</button>
            <button type="button" class="btn btn--ghost btn--sm" @click="quitando = false">Cancelar</button>
          </span>
        </footer>
      </template>
    </template>

    <DetalleTarea v-if="tarea" :key="tarea.id" :tarea="tarea" :agentes="proyecto.agentes" :repo="proyecto.repo" :accion="ordenar" @cerrar="abierta = null" />
  </section>
</template>

<style scoped>
.oficina {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}

.oficina h2 {
  margin: 0;
}

.barra {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.selector {
  flex: 1 1 260px;
  max-width: 460px;
  margin: 0;
}

.botones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Only a place to go to: without anything to decide it takes no room */
.decidir {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  scroll-margin-top: 90px;
}

.decidir:focus {
  outline: none;
}

.decidir:not(:has(*)) {
  display: none;
}

.pruebas {
  display: grid;
  gap: 8px;
  margin: 0;
  padding-left: 24px;
}

.nuevo h3 {
  margin: 8px 0 0;
}

.nuevo {
  display: grid;
  gap: 12px;
  justify-items: start;
  padding: 20px;
}

.nuevo .field,
.cambios {
  width: 100%;
  margin: 0;
}

.cambios {
  display: grid;
  gap: 10px;
  justify-items: start;
}

.opcion {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ayuda {
  margin: 6px 0 0;
  font-size: 0.9rem;
}

.texto {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.aviso {
  margin: 0;
  padding: 12px 16px;
  border: 1px solid var(--accent);
  border-radius: var(--radius);
}

.clave {
  user-select: all;
  overflow-wrap: anywhere;
}

.error {
  margin: 0;
  color: var(--extremo);
}

.aprobada {
  margin-top: 12px;
}

.turnos {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.92rem;
}

.turnos code {
  display: block;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.pie {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
</style>
