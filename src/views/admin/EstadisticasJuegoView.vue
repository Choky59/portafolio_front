<script setup>
/**
 * ESTADÍSTICAS de Edge Racers: cuánta gente juega DE VERDAD (carreras en el teléfono, con o sin
 * internet), no cuántos se conectan. Lo calcula el servidor del juego (servidor/telemetria.ts) con
 * lo que cada teléfono manda cuando tiene red. Sirve para el reporte a patrocinadores: se imprime
 * en una página (solo agregados) y se exporta en CSV.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { getEstadisticasJuego } from '../../api/admin'
import { mensajeError } from '../../api/client'

const RANGOS = [
  { dias: 7, texto: '7 días' },
  { dias: 30, texto: '30 días' },
  { dias: 90, texto: '90 días' },
  { dias: 365, texto: 'Último año' },
]
const MODOS = [
  { id: 'copa', nombre: 'Copa (Normal)' },
  { id: 'copaDificil', nombre: 'Copa (Difícil)' },
  { id: 'libre', nombre: 'Carrera libre' },
  { id: 'online', nombre: 'En línea' },
  { id: 'tutorial', nombre: 'Tutorial' },
]
const PLATAFORMAS = { android: 'Android', ios: 'iPhone', web: 'Web', desconocida: 'Desconocida' }
const PROVEEDORES = { anonymous: 'Invitado', 'google.com': 'Google', 'apple.com': 'Apple' }

const rango = ref(30)
const datos = ref(null)
const error = ref(null)
const cargando = ref(false)
let pedido = null

/** Hoy en Hermosillo (el servidor cuenta los días con esa zona) */
function hoyHermosillo() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Hermosillo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
function restarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
}

async function cargar() {
  pedido?.abort()
  pedido = new AbortController()
  cargando.value = true
  const hasta = hoyHermosillo()
  try {
    datos.value = await getEstadisticasJuego({ desde: restarDias(hasta, rango.value - 1), hasta }, pedido.signal)
    error.value = null
  } catch (err) {
    if (err?.name !== 'AbortError') error.value = err
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)
watch(rango, cargar)

const k = computed(() => datos.value?.kpis ?? null)
const num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('es-MX'))
const pct = (n) => (n === null || n === undefined ? '—' : `${num(n)} %`)
const fechaCorta = (dia) => new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/* ---- Jugadores por día (barras, una serie) ---- */
const ANCHO = 720
const ALTO = 180
const MARGEN = { arriba: 12, abajo: 22, izq: 34 }
const porDia = computed(() => datos.value?.porDia ?? [])
const maxDia = computed(() => Math.max(1, ...porDia.value.map((d) => d.jugadores)))
/** Marcas del eje y: 0, la mitad y el máximo redondeado */
const ejeY = computed(() => {
  const m = maxDia.value
  const paso = Math.max(1, Math.ceil(m / 4))
  return Array.from({ length: Math.floor(m / paso) + 1 }, (_, i) => i * paso)
})
const barras = computed(() => {
  const n = porDia.value.length || 1
  const ancho = (ANCHO - MARGEN.izq) / n
  const alto = ALTO - MARGEN.arriba - MARGEN.abajo
  return porDia.value.map((d, i) => {
    const h = (d.jugadores / maxDia.value) * alto
    return { ...d, x: MARGEN.izq + i * ancho, ancho, w: Math.max(1, ancho - 2), y: MARGEN.arriba + alto - h, h }
  })
})
const yEje = (v) => MARGEN.arriba + (ALTO - MARGEN.arriba - MARGEN.abajo) * (1 - v / maxDia.value)
/** Cuántas etiquetas de fecha caben abajo */
const cadaEtiqueta = computed(() => Math.max(1, Math.ceil(porDia.value.length / 8)))
const encima = ref(null)

/* ---- Carreras por modo, con y sin red ---- */
const modos = computed(() => {
  const m = datos.value?.modos ?? {}
  const filas = MODOS.map((x) => ({
    ...x,
    conRed: m[x.id]?.conRed?.iniciadas ?? 0,
    sinRed: m[x.id]?.sinRed?.iniciadas ?? 0,
    terminadas: (m[x.id]?.conRed?.terminadas ?? 0) + (m[x.id]?.sinRed?.terminadas ?? 0),
  })).map((f) => ({ ...f, total: f.conRed + f.sinRed }))
  const max = Math.max(1, ...filas.map((f) => f.total))
  return filas.map((f) => ({ ...f, pctCon: (100 * f.conRed) / max, pctSin: (100 * f.sinRed) / max }))
})

/* ---- Horas pico (mapa de calor día × hora, secuencial de un tono) ---- */
const calor = computed(() => datos.value?.calor ?? null)
const maxCalor = computed(() => Math.max(1, ...(calor.value?.carreras.flat() ?? [0])))
const NOMBRES_DIA = { dom: 'Dom', lun: 'Lun', mar: 'Mar', mie: 'Mié', jue: 'Jue', vie: 'Vie', sab: 'Sáb' }
/** Lunes primero */
const ordenDias = [1, 2, 3, 4, 5, 6, 0]
const intensidad = (v) => (v ? 18 + Math.round((82 * v) / maxCalor.value) : 0)
const horaPico = computed(() => {
  const h = datos.value?.horas ?? []
  return h.length ? h.reduce((a, b) => (b.carreras > a.carreras ? b : a)) : null
})

/* ---- Listas ---- */
function lista(items, nombre = (x) => x.id) {
  const max = Math.max(1, ...items.map((i) => i.n))
  return items.map((i) => ({ nombre: nombre(i), n: i.n, pct: (100 * i.n) / max }))
}
const ciudades = computed(() => {
  const c = (datos.value?.ciudades ?? []).map((x) => ({ id: x.ciudad, n: x.jugadores, region: x.region, pais: x.pais }))
  return lista(c, (x) => [x.id, x.region, x.pais].filter(Boolean).join(', '))
})
const pistas = computed(() => lista(datos.value?.pistas ?? []))
const vehiculos = computed(() => lista(datos.value?.vehiculos ?? []))
const plataformas = computed(() => lista(datos.value?.plataformas ?? [], (x) => PLATAFORMAS[x.id] ?? x.id))
const proveedores = computed(() => lista(datos.value?.proveedores ?? [], (x) => PROVEEDORES[x.id] ?? x.id))
const pctHermosillo = computed(() => {
  const j = k.value?.jugadores
  const h = datos.value?.ciudades?.find((c) => c.ciudad === 'Hermosillo')?.jugadores ?? 0
  const conCiudad = (j ?? 0) - (datos.value?.sinUbicacion ?? 0)
  return conCiudad > 0 ? Math.round((100 * h) / conCiudad) : null
})

/* ---- Exportar ---- */
function csv() {
  const filas = [
    ['dia', 'jugadores', 'solo_abrieron', 'dispositivos', 'jugadores_nuevos', 'cuentas_nuevas', 'carreras', 'aperturas', 'minutos_jugados', 'minutos_app'],
    ...porDia.value.map((d) => [d.dia, d.jugadores, d.soloAbrieron, d.instalaciones, d.nuevosJugadores, d.nuevasCuentas, d.carreras, d.aperturas, d.minutosJugados, d.minutosApp]),
  ]
  const blob = new Blob([filas.map((f) => f.join(',')).join('\n')], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `edge-racers-${datos.value.rango.desde}_${datos.value.rango.hasta}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
const imprimir = () => window.print()
</script>

<template>
  <section class="est viz-root">
    <div class="est__cabecera">
      <div>
        <h2 class="est__titulo">Estadísticas · Edge Racers</h2>
        <p class="muted">
          Jugadores = cuentas que corrieron al menos una carrera (en cualquier teléfono, con o sin internet).
          <template v-if="datos">{{ fechaCorta(datos.rango.desde) }} – {{ fechaCorta(datos.rango.hasta) }}</template>
        </p>
      </div>
      <div class="est__controles no-imprimir" role="group" aria-label="Rango">
        <button v-for="r in RANGOS" :key="r.dias" type="button" class="btn btn--sm" :class="{ 'btn--ghost': rango !== r.dias }" :aria-pressed="rango === r.dias" @click="rango = r.dias">
          {{ r.texto }}
        </button>
        <button type="button" class="btn btn--sm btn--ghost" :disabled="!datos" @click="csv">CSV</button>
        <button type="button" class="btn btn--sm btn--ghost" :disabled="!datos" @click="imprimir">Reporte (PDF)</button>
      </div>
    </div>

    <p v-if="error" class="est__error" role="alert">{{ mensajeError(error) }}</p>
    <p v-else-if="cargando && !datos" class="muted">Cargando…</p>

    <template v-if="datos && k">
      <!-- Los números principales -->
      <div class="est__kpis">
        <div class="kpi card">
          <span class="kpi__valor">{{ num(k.jugadores) }}</span>
          <span class="kpi__nombre">Jugadores en el periodo</span>
          <span class="kpi__extra muted">{{ num(k.cuentasTotales) }} cuentas en total</span>
        </div>
        <div class="kpi card">
          <span class="kpi__valor">{{ num(k.dauPromedio) }}</span>
          <span class="kpi__nombre">Jugadores al día (promedio)</span>
          <span class="kpi__extra muted">{{ num(k.wau) }} en los últimos 7 días · {{ num(k.mau) }} en 30</span>
        </div>
        <div class="kpi card">
          <span class="kpi__valor">{{ num(k.minutosJugadosPorJugadorDia) }} min</span>
          <span class="kpi__nombre">Jugados por jugador al día</span>
          <span class="kpi__extra muted">{{ num(k.horasJugadasTotales) }} h en total · app abierta {{ num(k.minutosAppPorUsuarioDia) }} min</span>
        </div>
        <div class="kpi card">
          <span class="kpi__valor">{{ num(k.carreras) }}</span>
          <span class="kpi__nombre">Carreras</span>
          <span class="kpi__extra muted">{{ pct(k.pctCarrerasSinRed) }} sin internet · {{ pct(k.pctCarrerasTerminadas) }} terminadas</span>
        </div>
        <div class="kpi card">
          <span class="kpi__valor">{{ pct(k.retencion.d7.pct) }}</span>
          <span class="kpi__nombre">Vuelven a la semana (D7)</span>
          <span class="kpi__extra muted">D1 {{ pct(k.retencion.d1.pct) }} · D30 {{ pct(k.retencion.d30.pct) }}</span>
        </div>
        <div class="kpi card">
          <span class="kpi__valor">{{ pctHermosillo === null ? '—' : `${pctHermosillo} %` }}</span>
          <span class="kpi__nombre">Juegan desde Hermosillo</span>
          <span class="kpi__extra muted">de los jugadores con ciudad conocida</span>
        </div>
      </div>

      <!-- Jugadores por día -->
      <figure class="graf card est__bloque">
        <figcaption class="est__subtitulo">Jugadores por día</figcaption>
        <div class="graf__area" @mouseleave="encima = null">
          <svg :viewBox="`0 0 ${ANCHO} ${ALTO}`" width="100%" role="img" :aria-label="`Jugadores por día, máximo ${maxDia}`">
            <g class="graf__eje">
              <template v-for="v in ejeY" :key="v">
                <line :x1="MARGEN.izq" :x2="ANCHO" :y1="yEje(v)" :y2="yEje(v)" />
                <text :x="MARGEN.izq - 6" :y="yEje(v) + 4" text-anchor="end">{{ v }}</text>
              </template>
              <template v-for="(b, i) in barras" :key="b.dia">
                <text v-if="i % cadaEtiqueta === 0" :x="b.x + b.ancho / 2" :y="ALTO - 6" text-anchor="middle">{{ fechaCorta(b.dia) }}</text>
              </template>
            </g>
            <g>
              <template v-for="b in barras" :key="b.dia">
                <path
                  v-if="b.h > 0"
                  class="est__barra"
                  :class="{ 'est__barra--encima': encima?.dia === b.dia }"
                  :d="`M${b.x + 1},${b.y + b.h} V${b.y + Math.min(4, b.h)} q0,-${Math.min(4, b.h)} ${Math.min(4, b.w / 2)},-${Math.min(4, b.h)} H${b.x + 1 + b.w - Math.min(4, b.w / 2)} q${Math.min(4, b.w / 2)},0 ${Math.min(4, b.w / 2)},${Math.min(4, b.h)} V${b.y + b.h} Z`"
                />
                <!-- Zona de hover más grande que la barra -->
                <rect :x="b.x" :y="MARGEN.arriba" :width="b.ancho" :height="ALTO - MARGEN.arriba - MARGEN.abajo" fill="transparent" @mouseenter="encima = b" />
              </template>
            </g>
          </svg>
          <div v-if="encima" class="graf__tooltip" :style="{ left: `${((encima.x + encima.ancho / 2) / ANCHO) * 100}%`, top: `${(encima.y / ALTO) * 100}%` }">
            <strong>{{ fechaCorta(encima.dia) }}</strong>
            <span>{{ encima.jugadores }} jugadores · {{ encima.carreras }} carreras</span>
            <span class="muted">{{ encima.minutosJugados }} min jugados · {{ encima.soloAbrieron }} abrieron sin jugar</span>
            <span class="muted">{{ encima.nuevosJugadores }} jugadores nuevos · {{ encima.nuevasCuentas }} cuentas nuevas</span>
          </div>
        </div>
        <p class="graf__nota muted">
          Los últimos días pueden subir: los teléfonos que juegan sin internet mandan lo jugado cuando vuelven a tener red.
        </p>
        <details class="no-imprimir">
          <summary class="muted">Ver la tabla</summary>
          <table class="est__tabla">
            <thead>
              <tr><th>Día</th><th>Jugadores</th><th>Solo abrieron</th><th>Nuevos</th><th>Cuentas nuevas</th><th>Carreras</th><th>Min jugados</th></tr>
            </thead>
            <tbody>
              <tr v-for="d in porDia" :key="d.dia">
                <td>{{ d.dia }}</td><td>{{ d.jugadores }}</td><td>{{ d.soloAbrieron }}</td><td>{{ d.nuevosJugadores }}</td><td>{{ d.nuevasCuentas }}</td><td>{{ d.carreras }}</td><td>{{ d.minutosJugados }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </figure>

      <div class="est__dos">
        <!-- Modo × conectividad -->
        <figure class="card est__bloque">
          <figcaption class="est__subtitulo">Carreras por modo</figcaption>
          <div class="leyenda">
            <span><i class="muestra muestra--con" /> Con internet</span>
            <span><i class="muestra muestra--sin" /> Sin internet</span>
          </div>
          <ul class="barras">
            <li v-for="m in modos" :key="m.id" class="barras__fila" :title="`${m.nombre}: ${m.conRed} con internet, ${m.sinRed} sin internet, ${m.terminadas} terminadas`">
              <span class="barras__nombre">{{ m.nombre }}</span>
              <span class="barras__pista">
                <span v-if="m.conRed" class="barras__barra barras__barra--con" :style="{ width: `${m.pctCon}%` }" />
                <span v-if="m.sinRed" class="barras__barra barras__barra--sin" :style="{ width: `${m.pctSin}%` }" />
              </span>
              <span class="barras__valor">{{ num(m.conRed) }} / {{ num(m.sinRed) }}</span>
            </li>
          </ul>
        </figure>

        <!-- Ciudades -->
        <figure class="card est__bloque">
          <figcaption class="est__subtitulo">Ciudades (jugadores)</figcaption>
          <ul v-if="ciudades.length" class="barras">
            <li v-for="c in ciudades" :key="c.nombre" class="barras__fila">
              <span class="barras__nombre">{{ c.nombre }}</span>
              <span class="barras__pista"><span class="barras__barra" :style="{ width: `${c.pct}%` }" /></span>
              <span class="barras__valor">{{ num(c.n) }}</span>
            </li>
          </ul>
          <p v-else class="muted">Todavía sin ciudades.</p>
          <p class="graf__nota muted">
            Ciudad aproximada por la red al jugar (la IP no se guarda). {{ num(datos.sinUbicacion) }} jugadores sin ciudad conocida: solo jugaron sin internet.
          </p>
        </figure>
      </div>

      <!-- Horas pico -->
      <figure class="card est__bloque">
        <figcaption class="est__subtitulo">
          Horas pico (carreras, hora de Hermosillo)
          <span v-if="horaPico?.carreras" class="muted"> · la más fuerte: {{ horaPico.hora }}:00</span>
        </figcaption>
        <div class="calor" role="table" aria-label="Carreras por día de la semana y hora">
          <div class="calor__fila" role="row">
            <span class="calor__dia" />
            <span v-for="h in 24" :key="h" class="calor__hora" role="columnheader">{{ (h - 1) % 3 === 0 ? h - 1 : '' }}</span>
          </div>
          <div v-for="d in ordenDias" :key="d" class="calor__fila" role="row">
            <span class="calor__dia" role="rowheader">{{ NOMBRES_DIA[calor.dias[d]] }}</span>
            <span
              v-for="(v, h) in calor.carreras[d]"
              :key="h"
              class="calor__celda"
              role="cell"
              :style="{ '--i': `${intensidad(v)}%` }"
              :title="`${NOMBRES_DIA[calor.dias[d]]} ${h}:00 · ${v} carreras`"
            />
          </div>
          <div class="calor__escala muted"><span>menos</span><i /><span>más</span></div>
        </div>
      </figure>

      <div class="est__tres">
        <figure class="card est__bloque">
          <figcaption class="est__subtitulo">Plataformas (jugadores)</figcaption>
          <ul class="barras">
            <li v-for="p in plataformas" :key="p.nombre" class="barras__fila">
              <span class="barras__nombre">{{ p.nombre }}</span>
              <span class="barras__pista"><span class="barras__barra" :style="{ width: `${p.pct}%` }" /></span>
              <span class="barras__valor">{{ num(p.n) }}</span>
            </li>
          </ul>
          <p class="est__mini muted">Cuentas: <template v-for="(p, i) in proveedores" :key="p.nombre">{{ i ? ' · ' : '' }}{{ p.nombre }} {{ num(p.n) }}</template></p>
        </figure>
        <figure class="card est__bloque">
          <figcaption class="est__subtitulo">Pistas más corridas</figcaption>
          <ul class="barras">
            <li v-for="p in pistas" :key="p.nombre" class="barras__fila">
              <span class="barras__nombre">{{ p.nombre }}</span>
              <span class="barras__pista"><span class="barras__barra" :style="{ width: `${p.pct}%` }" /></span>
              <span class="barras__valor">{{ num(p.n) }}</span>
            </li>
          </ul>
        </figure>
        <figure class="card est__bloque">
          <figcaption class="est__subtitulo">Vehículos</figcaption>
          <ul class="barras">
            <li v-for="p in vehiculos" :key="p.nombre" class="barras__fila">
              <span class="barras__nombre">{{ p.nombre }}</span>
              <span class="barras__pista"><span class="barras__barra" :style="{ width: `${p.pct}%` }" /></span>
              <span class="barras__valor">{{ num(p.n) }}</span>
            </li>
          </ul>
        </figure>
      </div>

      <!-- Retención por semana de llegada -->
      <figure v-if="datos.cohortes.length" class="card est__bloque">
        <figcaption class="est__subtitulo">Retención por semana en que empezaron a jugar</figcaption>
        <table class="est__tabla">
          <thead><tr><th>Semana</th><th>Nuevos</th><th>Volvieron al día siguiente</th><th>A los 7 días</th><th>A los 30 días</th></tr></thead>
          <tbody>
            <tr v-for="c in datos.cohortes" :key="c.semana">
              <td>{{ fechaCorta(c.semana) }}</td><td>{{ c.nuevos }}</td><td>{{ pct(c.d1) }}</td><td>{{ pct(c.d7) }}</td><td>{{ pct(c.d30) }}</td>
            </tr>
          </tbody>
        </table>
      </figure>

      <p class="est__calidad muted no-imprimir">
        Datos: {{ num(datos.calidad.documentos) }} días-teléfono recibidos · {{ pct(datos.calidad.pctDiasTarde) }} llegaron tarde (se jugaron sin internet) ·
        {{ num(datos.calidad.diasDescartados) }} días perdidos (más de 60 días sin red) · origen: {{ datos.origen === 'local' ? 'este backend' : 'servidor del juego' }}
      </p>
    </template>
  </section>
</template>

<style scoped>
/* Slots 1 y 2 de la paleta de referencia de dataviz, validados contra las superficies del sitio */
.viz-root {
  --s-con: #338ced;
  --s-sin: #e76624;
}
@media (prefers-color-scheme: light) {
  :root:where(:not([data-theme='dark'])) .viz-root {
    --s-con: #257de0;
    --s-sin: #f47230;
  }
}
:root[data-theme='light'] .viz-root {
  --s-con: #257de0;
  --s-sin: #f47230;
}

.est {
  display: grid;
  gap: 16px;
}
.est__cabecera {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
}
.est__titulo {
  margin: 0;
}
.est__cabecera p {
  margin: 4px 0 0;
}
.est__controles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.est__error {
  color: var(--extremo);
}
.est__kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
}
.kpi {
  display: grid;
  gap: 2px;
  padding: 14px 16px;
}
.kpi__valor {
  font-size: 1.9rem;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.kpi__nombre {
  font-weight: 600;
}
.kpi__extra {
  font-size: 0.8rem;
}
.est__bloque {
  margin: 0;
  padding: 14px 16px;
}
.est__subtitulo {
  font-weight: 700;
  margin-bottom: 10px;
}
.est__dos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}
.est__tres {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
}
.est__barra {
  fill: var(--s-con);
}
.est__barra--encima {
  opacity: 0.8;
}
.est__tabla {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}
.est__tabla th,
.est__tabla td {
  padding: 4px 8px;
  text-align: right;
  border-bottom: 1px solid var(--border);
}
.est__tabla th:first-child,
.est__tabla td:first-child {
  text-align: left;
}
.est__mini {
  font-size: 0.8rem;
  margin: 8px 0 0;
}
.est__calidad {
  font-size: 0.8rem;
}

/* Barras horizontales con su valor siempre visible */
.leyenda {
  display: flex;
  gap: 14px;
  font-size: 0.85rem;
  margin-bottom: 8px;
}
.muestra {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  vertical-align: -1px;
}
.muestra--con {
  background: var(--s-con);
}
.muestra--sin {
  background: var(--s-sin);
}
.barras {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.barras__fila {
  display: grid;
  grid-template-columns: minmax(90px, 38%) 1fr auto;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
}
.barras__nombre {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.barras__pista {
  display: flex;
  gap: 2px;
  height: 12px;
}
.barras__barra {
  height: 100%;
  background: var(--s-con);
  border-radius: 0 4px 4px 0;
  min-width: 2px;
}
.barras__barra--sin {
  background: var(--s-sin);
}
.barras__barra--con:has(+ .barras__barra--sin) {
  border-radius: 0;
}
.barras__valor {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

/* Mapa de calor: un solo tono, de la superficie al azul */
.calor {
  display: grid;
  gap: 2px;
  overflow-x: auto;
}
.calor__fila {
  display: grid;
  grid-template-columns: 34px repeat(24, minmax(12px, 1fr));
  gap: 2px;
  align-items: center;
}
.calor__dia,
.calor__hora {
  font-size: 0.72rem;
  color: var(--muted);
}
.calor__celda {
  height: 16px;
  border-radius: 3px;
  background: color-mix(in oklab, var(--s-con) var(--i), var(--surface-2));
}
.calor__escala {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.75rem;
  margin-top: 6px;
}
.calor__escala i {
  width: 120px;
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(to right, var(--surface-2), var(--s-con));
}

/* El reporte para patrocinadores: una página limpia, sin controles */
@media print {
  :global(.barra),
  :global(.pie),
  :global(.admin__header),
  :global(.admin__nav),
  .no-imprimir {
    display: none !important;
  }
  .est {
    gap: 10px;
  }
  .card {
    break-inside: avoid;
    box-shadow: none;
  }
}
</style>
