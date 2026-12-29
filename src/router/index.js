import { createRouter, createWebHistory } from 'vue-router'
import InicioView from '../views/InicioView.vue'
import { setHead } from '../composables/useHead'
import { useSession } from '../composables/useSession'

const routes = [
  {
    path: '/',
    name: 'inicio',
    component: InicioView,
    meta: {
      title: 'Jorge Andrés García Montiel · Proyectos de hardware y software',
      description:
        'Ingeniero en Mecatrónica en Hermosillo. Construyendo proyectos de hardware y software y abierto a nuevas oportunidades.',
    },
  },
  {
    // There's no separate list page: the projects live on the home page
    path: '/proyectos',
    redirect: { path: '/', hash: '#proyectos' },
  },
  {
    // The full-screen explorer of Proyecto #2 is gone: old links land on the project.
    // Before /proyectos/:slug so it isn't taken as a tab.
    path: '/proyectos/pulso-hermosillo/explorar',
    redirect: '/proyectos/pulso-hermosillo',
  },
  {
    // Project page: one layout (loads the project once) + one route per tab.
    // Titles come from the project itself (useHeadSeccion in each tab).
    path: '/proyectos/:slug',
    component: () => import('../views/proyecto/ProyectoLayout.vue'),
    meta: { pestanasProyecto: true },
    children: [
      { path: '', name: 'proyecto', component: () => import('../views/proyecto/ResumenView.vue') },
      { path: 'videos', name: 'proyecto-videos', component: () => import('../views/proyecto/VideosView.vue') },
      { path: 'videos/:video', name: 'proyecto-video', component: () => import('../views/proyecto/VideoView.vue') },
      { path: 'analisis', name: 'proyecto-analisis', component: () => import('../views/proyecto/AnalisisView.vue') },
      { path: 'como-funciona', name: 'proyecto-como-funciona', component: () => import('../views/proyecto/ComoFuncionaView.vue') },
      { path: 'materiales', name: 'proyecto-materiales', component: () => import('../views/proyecto/MaterialesView.vue') },
      { path: 'codigo', name: 'proyecto-codigo', component: () => import('../views/proyecto/CodigoView.vue') },
    ],
  },
  {
    path: '/admin/login',
    name: 'login',
    component: () => import('../views/admin/LoginView.vue'),
    meta: { title: 'Entrar · Panel', noindex: true },
  },
  {
    // Shared shell (session + section menu). Children inherit `requiereSesion`.
    path: '/admin',
    component: () => import('../views/admin/AdminLayout.vue'),
    meta: { noindex: true, requiereSesion: true },
    children: [
      {
        path: '',
        name: 'admin-inicio',
        component: () => import('../views/admin/AdminInicioView.vue'),
        meta: { title: 'Panel' },
      },
      {
        path: 'sensores',
        name: 'admin-sensores',
        component: () => import('../views/admin/SensoresView.vue'),
        meta: { title: 'Sensores · Panel' },
      },
      {
        path: 'archivos',
        name: 'admin-archivos',
        component: () => import('../views/admin/ArchivosView.vue'),
        meta: { title: 'Archivos · Panel' },
      },
      {
        path: 'analisis',
        name: 'admin-analisis',
        component: () => import('../views/admin/AnalisisNoticiasView.vue'),
        meta: { title: 'Análisis de noticias · Panel' },
      },
      {
        // Edge Racers: the game server's performance while people play
        path: 'status',
        name: 'admin-status',
        component: () => import('../views/admin/EstadoJuegoView.vue'),
        meta: { title: 'Status · Panel' },
      },
      {
        // Edge Racers: how many people really play, for the sponsors' report
        path: 'estadisticas',
        name: 'admin-estadisticas',
        component: () => import('../views/admin/EstadisticasJuegoView.vue'),
        meta: { title: 'Estadísticas · Panel' },
      },
      {
        // Copiloto de entrevistas: a card for each PC that is listening (interviewer/escuchar.py)
        path: 'entrevista',
        name: 'admin-entrevista',
        component: () => import('../views/admin/EntrevistaSalasView.vue'),
        meta: { title: 'Entrevista · Panel' },
      },
      {
        // Copiloto de entrevistas: every interview it listened to (several per PC), to review them
        path: 'entrevista/historial',
        name: 'admin-entrevista-historial',
        component: () => import('../views/admin/EntrevistasHistorialView.vue'),
        meta: { title: 'Historial · Entrevista · Panel' },
      },
      {
        // One interview: each question, what the copilot said, and the feedback
        path: 'entrevista/historial/:id',
        name: 'admin-entrevista-detalle',
        component: () => import('../views/admin/EntrevistaDetalleView.vue'),
        meta: { title: 'Entrevista · Historial · Panel' },
      },
      {
        // Proyecto #4: create projects for the agents, approve their plan and their delivery
        path: 'oficina',
        name: 'admin-oficina',
        component: () => import('../views/admin/OficinaView.vue'),
        meta: { title: 'Oficina · Panel' },
      },
      {
        // One match: each real player side by side (why one lags and another doesn't)
        path: 'status/:partida',
        name: 'admin-status-partida',
        component: () => import('../views/admin/PartidaJuegoView.vue'),
        meta: { title: 'Partida · Status · Panel' },
      },
    ],
  },
  {
    path: '/sobre-mi',
    name: 'sobre-mi',
    component: () => import('../views/SobreMiView.vue'),
    meta: {
      title: 'Sobre mí · Jorge Andrés García Montiel',
      description:
        'Jorge Andrés García Montiel: ingeniero en Mecatrónica (Tec de Monterrey) con 8 años en Innovación y Desarrollo. Electrónica, firmware y software.',
    },
  },
  {
    // Proyecto #3: el control del modo local vivía aquí; ahora la ruta manda a Edge Racers
    path: '/control',
    name: 'control',
    component: () => import('../views/ControlView.vue'),
    meta: { title: 'Control · Carreras en Hermosillo', noindex: true },
  },
  {
    // Copiloto de entrevistas: one sala's screens, one phone each (?p=1|2|3), full screen and
    // with the admin session. The salas (one per PC running interviewer/escuchar.py) are in
    // /admin/entrevista
    path: '/admin/entrevista/:sala',
    name: 'entrevista-sala',
    component: () => import('../views/EntrevistaView.vue'),
    meta: { title: 'Entrevista', noindex: true, pantallaCompleta: true, requiereSesion: true },
  },
  { path: '/entrevista', redirect: '/admin/entrevista' },
  {
    path: '/:pathMatch(.*)*',
    name: 'no-encontrado',
    component: () => import('../views/NotFoundView.vue'),
  },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 72 }

    // Switching tabs inside the same project: show the new tab from its start, right under
    // the sticky tab bar, instead of jumping back to the 3D header. If the user hasn't
    // scrolled into the content yet, don't move at all.
    if (to.meta.pestanasProyecto && from.meta.pestanasProyecto && to.params.slug === from.params.slug) {
      const BARRAS = 60 + 48 // fixed top bar + sticky tab bar
      const contenido = document.getElementById('contenido-seccion')
      if (contenido && contenido.getBoundingClientRect().top < BARRAS) {
        return { el: '#contenido-seccion', top: BARRAS }
      }
      return false
    }

    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  const { asegurar } = useSession()

  if (to.meta.requiereSesion && !(await asegurar())) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.name === 'login' && (await asegurar())) {
    return { name: 'admin-inicio' }
  }
})

router.afterEach((to) => {
  if (to.meta.title) {
    setHead({ title: to.meta.title, description: to.meta.description, noindex: to.meta.noindex })
  }
})
