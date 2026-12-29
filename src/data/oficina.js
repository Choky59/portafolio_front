/** Oficina de agentes: the words for what the server sends (portafolio_back/src/oficina/protocolo.ts) */
export const ROLES = [
  { clave: 'pm', nombre: 'Project manager', corto: 'PM' },
  { clave: 'disenador', nombre: 'Diseño', corto: 'Diseño' },
  { clave: 'backend', nombre: 'Backend', corto: 'Backend' },
  { clave: 'frontend', nombre: 'Frontend', corto: 'Frontend' },
  { clave: 'qa', nombre: 'QA', corto: 'QA' },
  // Draws what design and frontend ask for; the others are Claude
  { clave: 'arte', nombre: 'Arte (OpenAI)', corto: 'Arte' },
]
export const nombreRol = (clave) => ROLES.find((r) => r.clave === clave)?.nombre ?? 'Sistema'

/** The roles that take cards */
export const ROLES_TAREA = ROLES.filter((r) => ['disenador', 'backend', 'frontend'].includes(r.clave))

export const COLUMNAS = [
  { clave: 'por_hacer', nombre: 'Por hacer' },
  { clave: 'en_curso', nombre: 'En curso' },
  { clave: 'en_qa', nombre: 'En QA' },
  { clave: 'con_cambios', nombre: 'Con cambios' },
  { clave: 'listo', nombre: 'Listo' },
]

export const FASES = {
  creando: 'Creando el repositorio',
  planeando: 'Planeando',
  por_aprobar: 'Plan en revisión',
  trabajando: 'Trabajando',
  cerrando: 'Pruebas finales',
  por_entregar: 'Entrega en revisión',
  entregando: 'Entregando',
  terminado: 'Terminado',
  error: 'Detenido por un problema',
}

export const PAUSAS = {
  manual: 'En pausa',
  limite: 'Descanso: se alcanzó el límite de uso',
  sesion: 'En pausa: falta iniciar sesión en Claude',
  tope: 'Terminó la jornada: siguen mañana',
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
  dibujando: 'Dibujando',
}

/** What an agent is doing, in one short line */
export function queHace(agente) {
  if (agente.estado === 'bloqueado') return 'Necesita ayuda'
  if (agente.estado === 'trabajando') return ACTIVIDADES[agente.actividad] ?? 'Trabajando'
  return 'Libre'
}
