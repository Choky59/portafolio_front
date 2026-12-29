/** Oficina de agentes: the words for what the server sends (portafolio_back/src/oficina/protocolo.ts) */
/** Who is in the office when there is no project: { rol, nombre, color }, like the server's `agentes` */
export const EQUIPO_EJEMPLO = [
  { rol: 'pm', nombre: 'Project manager', color: 'pm' },
  { rol: 'disenador', nombre: 'Diseño', color: '1' },
  { rol: 'backend', nombre: 'Backend', color: '2' },
  { rol: 'frontend', nombre: 'Frontend', color: '3' },
  { rol: 'qa', nombre: 'QA', color: 'qa' },
  { rol: 'arte', nombre: 'Arte (OpenAI)', color: 'arte' },
]

/** The team changes with each project: names and colors come in its `agentes` */
export const nombreRol = (agentes, rol) => agentes?.find((a) => a.rol === rol)?.nombre ?? (rol?.startsWith('ev-') ? 'Experto invitado' : 'Equipo')
export const colorRol = (agentes, rol) => `var(--rol-${agentes?.find((a) => a.rol === rol)?.color ?? 'pm'})`

export const COLUMNAS = [
  { clave: 'por_hacer', nombre: 'Por hacer' },
  { clave: 'en_curso', nombre: 'En curso' },
  { clave: 'en_qa', nombre: 'En revisión' },
  { clave: 'con_cambios', nombre: 'Con cambios' },
  { clave: 'listo', nombre: 'Listo' },
]

export const FASES = {
  creando: 'Creando el repositorio',
  entendiendo: 'Estudiando el proyecto',
  propuesta: 'Diseñando las pantallas',
  planeando: 'Repartiendo el trabajo',
  por_responder: 'Esperando las respuestas del cliente',
  por_aprobar: 'Diseño listo para verse',
  trabajando: 'Trabajando',
  cerrando: 'Pruebas finales',
  preparando: 'Preparando la versión de prueba',
  por_entregar: 'Entrega en revisión',
  entregando: 'Entregando',
  publicando: 'Publicando en internet',
  terminado: 'Terminado',
  error: 'Detenido por un problema',
}

export const PAUSAS = {
  manual: 'En pausa',
  limite: 'Descanso: se alcanzó el límite de uso',
  sesion: 'En pausa: falta iniciar sesión en Claude',
  espera: 'En espera de su turno',
}

const ACTIVIDADES = {
  pensando: 'Pensando',
  leyendo: 'Leyendo el proyecto',
  escribiendo: 'Escribiendo',
  probando: 'Corriendo pruebas',
  instalando: 'Preparando su equipo',
  integrando: 'Integrando',
  imagen: 'Esperando una imagen',
  investigando: 'Investigando',
  dibujando: 'Dibujando',
}

/** What an agent is doing, in one short line */
export function queHace(agente) {
  if (agente.estado === 'bloqueado') return 'Necesita ayuda'
  if (agente.actividad === 'investigando') return ACTIVIDADES.investigando
  if (agente.tipo === 'opinion') return 'Criticando el diseño'
  if (agente.tipo === 'evaluadores') return 'Eligiendo a los expertos'
  if (agente.tipo === 'prototipo') return 'Construyendo una pantalla'
  if (agente.tipo === 'revision') return 'Dando su opinión'
  if (agente.estado === 'trabajando') return ACTIVIDADES[agente.actividad] ?? 'Trabajando'
  return 'Libre'
}
