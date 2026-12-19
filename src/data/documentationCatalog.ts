export type DocBookId = 'overview' | 'manuals' | 'code' | 'changelog';

export type DocAudience = 'all' | 'superadmin' | 'operator' | 'developer';

export type DocTargetTab =
  | 'overview'
  | 'analytics'
  | 'vehicles'
  | 'generators'
  | 'inverters'
  | 'users'
  | 'companies'
  | 'horometers'
  | 'outages'
  | 'services'
  | 'documentation';

export type DocBlock =
  | {
      type: 'prose';
      title?: string;
      paragraphs: string[];
    }
  | {
      type: 'kvList';
      title?: string;
      items: { key: string; value: string; mono?: boolean }[];
    }
  | {
      type: 'table';
      title?: string;
      headers: string[];
      rows: string[][];
      monoCols?: number[];
      caption?: string;
    }
  | {
      type: 'code';
      title?: string;
      language: string;
      code: string;
      caption?: string;
    }
  | {
      type: 'diagram';
      title?: string;
      ascii: string;
      caption?: string;
    }
  | {
      type: 'callout';
      tone: 'info' | 'warning' | 'invariant' | 'success';
      title: string;
      body: string;
    }
  | {
      type: 'steps';
      title?: string;
      steps: {
        title: string;
        detail: string;
        targetTab?: DocTargetTab;
        targetTabLabel?: string;
      }[];
    }
  | {
      type: 'checklist';
      title?: string;
      checklistId: string;
      items: string[];
    };

export interface DocChapter {
  id: string;
  code: string;
  book: DocBookId;
  title: string;
  subtitle: string;
  audiences: DocAudience[];
  lastUpdated: string;
  sourceFiles: string[];
  relatedTabs?: { id: DocTargetTab; label: string }[];
  blocks: DocBlock[];
}

export interface DocDownloadPackage {
  id: string;
  title: string;
  subtitle: string;
  category: 'system_doc' | 'user_manual' | 'ops_manual' | 'hardware_oem';
  version: string;
  audienceLabel: string;
  icon: string;
  accentColor: string;
  /** Ruta estática relativa en servidor (/uploads/manuals/...) cuando el PDF compilado esté disponible */
  staticPdfPath?: string;
  /** Archivo fuente en el repositorio si aplica */
  repoSourcePath?: string;
  /** Libro o capítulos que genera en la exportación HTML/PDF inmediata */
  printableBook?: DocBookId | 'all';
  pdfReady: boolean;
  pdfStatusLabel: string;
  highlights: string[];
}

export interface DocChangelogEntry {
  version: string;
  date: string;
  scope: string;
  summary: string;
  changes: string[];
  affectedFiles: string[];
}

export interface DocSyncMapping {
  componentOrArea: string;
  codePaths: string[];
  docChapterIds: string[];
  triggerRule: string;
}

export const DOC_METADATA = {
  productName: 'EDV Monitor — Empresas del Valle',
  docTitle: 'Documentación Integral y Manuales del Sistema',
  docVersion: 'v1.0',
  appVersion: '1.1.0',
  lastUpdated: '2026-12-05',
  repositoryName: 'edv-monitor',
  stackSummary: 'Expo SDK 57 · React Native 0.86 · React 19 · Supabase PostgreSQL/Realtime · Node Media Server',
  referenceModel: 'Adaptado de la arquitectura documental por capas (Ficha, Índice, Invariantes, Capas, Contratos, Manuales y QA)',
  registryFile: 'src/data/documentationCatalog.ts',
};

export const DOC_AUDIENCE_META: Record<DocAudience, { label: string; icon: string }> = {
  all: { label: 'Todos los perfiles', icon: 'apps' },
  superadmin: { label: 'Superusuario Web', icon: 'admin-panel-settings' },
  operator: { label: 'Operador / Técnico Móvil', icon: 'engineering' },
  developer: { label: 'Desarrollo / DevOps', icon: 'code' },
};

export const DOC_BOOK_META: Record<
  DocBookId,
  { id: DocBookId; label: string; shortLabel: string; icon: string; description: string }
> = {
  overview: {
    id: 'overview',
    label: 'Centro y Descargas PDF',
    shortLabel: 'Centro PDF',
    icon: 'auto-stories',
    description: 'Ficha maestra, descarga de manuales/PDFs, rutas de lectura sugeridas e invariantes del sistema.',
  },
  manuals: {
    id: 'manuals',
    label: 'Manuales de Usuario y Operación',
    shortLabel: 'Manuales',
    icon: 'menu-book',
    description: 'Guías paso a paso para Panel Web (:8081), App Móvil (:8082 / iOS / Android), Instalación y Backups.',
  },
  code: {
    id: 'code',
    label: 'Documentación del Código',
    shortLabel: 'Código',
    icon: 'integration-instructions',
    description: 'Recorrido técnico por capas: arquitectura, árbol de archivos, DB Supabase, contexto, servicios y UI.',
  },
  changelog: {
    id: 'changelog',
    label: 'Cambios y Mantenimiento',
    shortLabel: 'Mantenimiento',
    icon: 'update',
    description: 'Bitácora de versiones, matriz de actualización código-documentación y checklist antes de desplegar.',
  },
};

export const DOC_DOWNLOAD_CATALOG: DocDownloadPackage[] = [
  {
    id: 'pkg-code-docs',
    title: 'Documentación Técnica del Código',
    subtitle: 'Recorrido completo por capas de edv-monitor: arquitectura, Supabase, contexto, web, móvil y despliegue.',
    category: 'system_doc',
    version: 'v1.0 · App 1.1.0',
    audienceLabel: 'Desarrollo, QA y Arquitectura',
    icon: 'code',
    accentColor: '#3B82F6',
    staticPdfPath: '/uploads/manuals/EDV-Monitor-Documentacion-Codigo.pdf',
    repoSourcePath: 'src/data/documentationCatalog.ts',
    printableBook: 'code',
    pdfReady: false,
    pdfStatusLabel: 'Exportación A4 lista · PDF compilado pendiente de guía',
    highlights: [
      '10 capítulos técnicos por capas (C01 a C10)',
      'Inventario de 15+ tablas Supabase, RLS y buckets',
      'Contratos de MotoContext, servicios y componentes web/móvil',
    ],
  },
  {
    id: 'pkg-user-manual',
    title: 'Manual de Usuario — Panel Web y App Móvil',
    subtitle: 'Guía operativa para Superusuarios (Web :8081), Operadores y Técnicos (Móvil :8082 / Nativa).',
    category: 'user_manual',
    version: 'v1.0 · App 1.1.0',
    audienceLabel: 'Superusuario, Operadores y Técnicos',
    icon: 'menu-book',
    accentColor: '#10B981',
    staticPdfPath: '/uploads/manuals/EDV-Monitor-Manual-Usuario.pdf',
    repoSourcePath: 'src/data/documentationCatalog.ts',
    printableBook: 'manuals',
    pdfReady: false,
    pdfStatusLabel: 'Exportación A4 lista · PDF compilado pendiente de guía',
    highlights: [
      'Uso de los 11 módulos del Panel Web Administrativo',
      'App Móvil: Plantas, Baterías Must LP1600 y Vehículos/Billetera',
      'Flujos de cortes eléctricos, reportes ejecutivos e impresión',
    ],
  },
  {
    id: 'pkg-ops-manual',
    title: 'Manual de Instalación, Despliegue y Seguridad',
    subtitle: 'Variables .env, migraciones PostgreSQL, Media Server :8085, aaPanel (:8081), Vercel y EAS.',
    category: 'ops_manual',
    version: 'v1.0 · App 1.1.0',
    audienceLabel: 'DevOps, Infraestructura y Soporte',
    icon: 'dns',
    accentColor: '#F59E0B',
    staticPdfPath: '/uploads/manuals/EDV-Monitor-Manual-Instalacion-Operacion.pdf',
    repoSourcePath: 'AAPANEL_DEPLOY.md',
    printableBook: 'all',
    pdfReady: false,
    pdfStatusLabel: 'Exportación A4 lista · PDF compilado pendiente de guía',
    highlights: [
      'Scripts de setup DB/RLS/Storage y verificación checkRLS.js',
      'Despliegue en aaPanel (Nginx SPA + Node.js server.js)',
      'Diagnóstico y tabla de Troubleshooting en producción',
    ],
  },
  {
    id: 'pkg-must-lp1600',
    title: 'Manual OEM — Baterías MUST LP1600 LiFePO4',
    subtitle: 'Manual técnico oficial del fabricante para módulos LiFePO4 24V/48V (LP16-48200 / LP16-48100).',
    category: 'hardware_oem',
    version: 'OEM Oficial',
    audienceLabel: 'Técnicos e Ingeniería Eléctrica',
    icon: 'battery-charging-full',
    accentColor: '#0EA5E9',
    staticPdfPath: '/uploads/manuals/Must-LP1600-LiFePO4-Manual.pdf',
    repoSourcePath: 'assets/documentation/MUST/Must-LP1600-LiFePO4-Manual.pdf',
    pdfReady: true,
    pdfStatusLabel: 'PDF físico disponible en /uploads/manuals/',
    highlights: [
      'Especificaciones de voltaje nominal (51.2V / 25.6V) y corte BMS',
      'Comunicación CAN/RS485 con inversores Must PV1800 / PH1800 / EP3000',
      'Vida útil >= 6,000 ciclos al 80% DOD y rangos de carga',
    ],
  },
  {
    id: 'pkg-blue-power-c35-c55',
    title: 'Fichas Técnicas OEM — Blue Power Generation C35 y C55',
    subtitle: 'Especificaciones de grupos electrógenos Blue Power Generation almacenadas en assets/documentation.',
    category: 'hardware_oem',
    version: 'Spec Sheets OEM',
    audienceLabel: 'Mantenimiento y Operaciones',
    icon: 'precision-manufacturing',
    accentColor: '#6366F1',
    repoSourcePath: 'assets/documentation/BLUE POWER GENERATION/',
    pdfReady: false,
    pdfStatusLabel: 'En repositorio (assets/documentation/BLUE POWER GENERATION/)',
    highlights: [
      'C35-Spec-Sheet-LS.pdf (Grupo electrógeno 35 kVA)',
      'C55 Spec Sheet (LS).pdf (Grupo electrógeno 55 kVA)',
      'Referencia técnica de consumos, dimensiones y mantenimiento',
    ],
  },
];

export const DOC_CHAPTERS: DocChapter[] = [
  // =========================================================================
  // BOOK 1: OVERVIEW (CENTRO, FICHA E INVARIANTES)
  // =========================================================================
  {
    id: '00-introduccion',
    code: '00',
    book: 'overview',
    title: 'Ficha del Documento e Introducción',
    subtitle:
      'Propósito del ecosistema EDV Monitor, rutas de lectura según tu necesidad y reglas invariantes del código.',
    audiences: ['all', 'superadmin', 'operator', 'developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: ['PRODUCT.md', 'DESIGN.md', 'package.json', 'src/data/documentationCatalog.ts'],
    relatedTabs: [
      { id: 'overview', label: 'Resumen General' },
      { id: 'documentation', label: 'Centro de Documentación' },
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'Este centro de documentación explica cómo opera y cómo está construido EDV Monitor (Empresas del Valle), cubriendo tanto los manuales operativos para usuarios finales como la documentación técnica del código por capas.',
          'Está diseñado como documentación viva: la fuente de verdad estructurada reside en src/data/documentationCatalog.ts y debe actualizarse con cada cambio de módulos, esquemas de base de datos, flujos de usuario o scripts de despliegue.',
        ],
      },
      {
        type: 'kvList',
        title: 'Ficha técnica de esta edición',
        items: [
          { key: 'Sistema', value: 'EDV Monitor — Empresas del Valle S.A.' },
          { key: 'Versión App / Docs', value: 'App v1.1.0 · Documentación v1.0 (2026-12-05)' },
          { key: 'Plataformas', value: 'Panel Web Administrativo (:8081 / prod) + App Móvil (:8082 / iOS / Android)' },
          { key: 'Stack Principal', value: 'Expo SDK 57, React Native 0.86, React 19, Supabase, Node.js Media Server', mono: true },
          { key: 'Alcance del Repo', value: 'src/**, scripts/**, supabase/**, assets/**, docs/**, server.js', mono: true },
          { key: 'Fuente de Verdad Docs', value: 'src/data/documentationCatalog.ts', mono: true },
        ],
      },
      {
        type: 'table',
        title: 'Rutas de lectura sugeridas',
        headers: ['Si necesitas...', 'Lee en este orden', 'Perfil'],
        monoCols: [1],
        rows: [
          ['Operar el Panel Web como Superusuario', 'M01 Panel Web -> M04 Tablas y Reportes -> C08 Panel Web', 'Superusuario Web'],
          ['Reportar horómetros, cortes o baterías en móvil', 'M02 App Móvil -> M01 Cortes y Plantas', 'Operador / Técnico'],
          ['Entender la arquitectura completa del sistema', '00 Introducción -> C01 Arquitectura -> C02 Mapa -> C03 Entrypoints', 'Desarrollo'],
          ['Cambiar tablas o políticas RLS en Supabase', 'C04 Base de Datos -> C05 MotoContext -> M03 Instalación', 'Desarrollo / DevOps'],
          ['Agregar una pestaña web o pantalla móvil', 'C08 Panel Web -> C09 App Móvil -> Mantenimiento', 'Desarrollo'],
          ['Desplegar en aaPanel, Vercel o compilar APK', 'M03 Instalación y Despliegue -> C10 Seguridad y Convenciones', 'DevOps'],
        ],
      },
      {
        type: 'callout',
        tone: 'invariant',
        title: 'Regla de Oro de Actualización Continua',
        body: 'Cada nueva funcionalidad, tabla SQL, variable de entorno o cambio en un componente web/móvil debe quedar reflejada en src/data/documentationCatalog.ts y en el Changelog antes de cerrar el despliegue.',
      },
      {
        type: 'table',
        title: 'Invariantes que atraviesan todo el código',
        headers: ['#', 'Invariante', 'Dónde se garantiza'],
        monoCols: [2],
        rows: [
          ['1', 'Separación estricta Web (:8081/prod) vs Móvil (:8082/nativo); nunca se mezclan shells.', 'src/presentation/utils/platformMode.ts'],
          ['2', 'Cache-first en AsyncStorage + sincronización paralela Supabase con deduplicación por hash JSON.', 'src/presentation/context/MotoContext.tsx'],
          ['3', 'Las imágenes se guardan en disco (/uploads/<folder>/<fecha>/) y NO como base64 en PostgreSQL.', 'scripts/mediaUploadHandler.js · localMediaService.ts'],
          ['4', 'Los servicios técnicos de plantas eléctricas NO manejan montos ni costos financieros.', 'src/domain/entities/Generator.ts · ServicesTab.tsx'],
          ['5', 'Los servicios vehiculares sí registran costUSD y liters para métricas de combustible y flota.', 'src/domain/entities/Vehicle.ts · VehiclesSection.tsx'],
          ['6', 'Operadores y técnicos solo ven las plantas y vehículos asignados; Superadmin ve toda la flota.', 'MotoContext.tsx (userGenerators, userVehicles)'],
          ['7', 'Cada corte eléctrico audita quién lo inició y quién reportó el regreso del servicio.', 'outageActor.ts · power_outages'],
          ['8', 'DATABASE_URL y credenciales PostgreSQL nunca se exponen en EXPO_PUBLIC_* ni al cliente.', 'src/constants/config.ts · scripts/*.js'],
          ['9', 'Los consentimientos legales (Términos, Privacidad, Cookies) son inmutables bajo RLS (solo INSERT/SELECT).', 'scripts/create_legal_consents_table.sql'],
          ['10', 'Impresión y exportación A4 mediante iframe aislado y escapeHtml para prevenir XSS en plantillas.', 'src/presentation/utils/webPrint.ts'],
        ],
      },
    ],
  },

  // =========================================================================
  // BOOK 2: MANUALES DE USUARIO Y OPERACIÓN
  // =========================================================================
  {
    id: 'M01-manual-web',
    code: 'M01',
    book: 'manuals',
    title: 'Manual de Usuario — Panel Web Administrativo',
    subtitle:
      'Guía operativa completa del Superusuario para gestionar flota energética, vehículos, inversores Must, usuarios y reportes.',
    audiences: ['superadmin', 'all'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/presentation/components/web/AdminDashboard.tsx',
      'src/presentation/components/web/AnalyticsDashboardSection.tsx',
      'src/presentation/components/web/VehiclesSection.tsx',
      'src/presentation/components/web/InverterBatterySection.tsx',
    ],
    relatedTabs: [
      { id: 'overview', label: 'Resumen General' },
      { id: 'analytics', label: 'Estadísticas' },
      { id: 'vehicles', label: 'Vehículos' },
      { id: 'generators', label: 'Plantas' },
      { id: 'inverters', label: 'Inversores Must' },
      { id: 'outages', label: 'Cortes Eléctricos' },
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'El Panel Web Administrativo está optimizado para navegadores de escritorio, tablets y móviles en el puerto :8081 (desarrollo) o en tu dominio corporativo de producción. Solo los usuarios autenticados en modo web acceden a esta consola centralizada.',
          'La barra superior muestra la identidad corporativa Empresas del Valle, el indicador de rol, el correo activo, el interruptor de tema Claro/Oscuro y el botón de cierre de sesión. En pantallas menores a 768 px, la barra lateral se convierte en un cajón deslizable desde el botón de menú.',
        ],
      },
      {
        type: 'table',
        title: 'Inventario de pestañas del Panel Web',
        headers: ['Pestaña', 'Propósito operativo', 'Acciones principales'],
        rows: [
          ['Resumen General', 'Vista ejecutiva con 6 KPIs en vivo, tarjetas de plantas activas y comparativa rápida.', 'Abrir informe de planta, saltar a Estadísticas o Flota'],
          ['Estadísticas y Comparativas', 'Analítica de flota por período (todo, 7d, 30d, mes, 90d) y empresa.', 'Ranking empresas, comparativa 1 a 1, CSV y Reporte A4'],
          ['Flota de Vehículos', 'Gestión de motos y carros, gastos de combustible, servicios, odómetros y Billetera Legal.', 'Alta/edición vehículo, asignar piloto, papeles, CSV/PDF'],
          ['Plantas Eléctricas', 'Catálogo y administración técnica de grupos electrógenos por empresa y departamento.', 'Crear/editar/eliminar planta, cambiar estado, Reporte'],
          ['Inversores & Baterías Must', 'Supervisión diaria de % SoC, voltaje DC, ciclos BMS y evidencias de bancos LP1600.', 'Registrar reporte SoC, desglose módulos, CSV y PDF'],
          ['Crear / Gestionar Usuarios', 'Alta y edición de operadores, técnicos y superadministradores vía RPC segura.', 'Asignar múltiples plantas y vehículos a cada usuario'],
          ['Empresas & Dptos', 'Estructura organizacional con logotipos/imágenes locales en /uploads.', 'Crear/editar/eliminar empresas y departamentos'],
          ['Horómetros en Vivo', 'Bitácora cronológica de lecturas de horas y deltas acumulativos.', 'Auditoría de lecturas ingresadas desde app móvil'],
          ['Cortes Eléctricos', 'Control total de fallas de red eléctrica comercial, estado activo y tiempos ATS.', 'Anexar corte, finalizar corte activo, editar, eliminar'],
          ['Mantenimientos', 'Historial técnico preventivo de plantas eléctricas sin montos ni costos.', 'Auditoría de cambios de aceite, filtros y chequeos'],
          ['Documentación', 'Este centro unificado de manuales, arquitectura del código, descargas PDF y changelog.', 'Buscar, consultar por rol, copiar comandos, exportar PDF'],
        ],
      },
      {
        type: 'steps',
        title: 'Flujo 1: Dar de alta una empresa, una planta y asignar operadores',
        steps: [
          {
            title: 'Registrar Empresa y Departamento',
            detail: 'Abre "Empresas & Dptos", crea la empresa y luego cambia a la subpestaña "Departamentos" para vincular el área técnica (p. ej. Infraestructura o DataCenter). Puedes cargar una imagen corporativa con ImageUploader.',
            targetTab: 'companies',
            targetTabLabel: 'Ir a Empresas & Dptos',
          },
          {
            title: 'Registrar la Planta Eléctrica',
            detail: 'En "Plantas Eléctricas" pulsa "+ Anexar Planta", elige un modelo del catálogo (Blue Power C125, C75, Caterpillar, Cummins, etc.) o ingresa datos personalizados, asigna capacidad kVA, intervalo de servicio (200/250 h), empresa y departamento.',
            targetTab: 'generators',
            targetTabLabel: 'Ir a Plantas Eléctricas',
          },
          {
            title: 'Crear Usuario y Vincular Plantas / Vehículos',
            detail: 'En "Crear / Gestionar Usuarios" completa nombre, correo, contraseña y rol. Selecciona una o múltiples plantas eléctricas y, si corresponde, asigna vehículos corporativos para habilitar el módulo vehicular en la app móvil del usuario.',
            targetTab: 'users',
            targetTabLabel: 'Ir a Usuarios',
          },
        ],
      },
      {
        type: 'steps',
        title: 'Flujo 2: Registrar o finalizar un corte eléctrico desde Web',
        steps: [
          {
            title: 'Monitorear o Anexar Corte',
            detail: 'En "Cortes Eléctricos", verifica si existe un corte ACTIVO en curso. Usa "+ Anexar Corte Eléctrico" para registrar un evento histórico o activo indicando si la transferencia automática (ATS) arrancó la planta.',
            targetTab: 'outages',
            targetTabLabel: 'Ir a Cortes Eléctricos',
          },
          {
            title: 'Finalizar Corte Activo',
            detail: 'Pulsa "Finalizar Corte Activo" (o el botón de energía verde en la fila). El sistema calcula los minutos totales sin red eléctrica, registra quién cerró el evento y devuelve la planta a modo STANDBY.',
            targetTab: 'outages',
            targetTabLabel: 'Ir a Cortes Eléctricos',
          },
        ],
      },
      {
        type: 'steps',
        title: 'Flujo 3: Supervisión de Baterías Must LP1600 y Flota Vehicular',
        steps: [
          {
            title: 'Auditar Cumplimiento Diario de Baterías Must',
            detail: 'En "Inversores & Baterías Must", registra sistemas Must (PV1800, PH1800, EP3000) con sus bancos LP1600 (24V/48V). La pestaña indica qué sedes ya reportaron hoy su % SoC y cuáles están pendientes o en alerta baja (<25% / <15%). Puedes abrir el Manual OEM LP1600 y generar reporte PDF/CSV.',
            targetTab: 'inverters',
            targetTabLabel: 'Ir a Inversores Must',
          },
          {
            title: 'Controlar Vehículos y Billetera de Documentos',
            detail: 'En "Flota de Vehículos", alterna entre las subpestañas Flota, Papeles Legales, Combustible y Gastos, Servicios y Odómetros. El sistema alerta documentos próximos a vencer (<30 días) o vencidos y genera fichas ejecutivas imprimibles por unidad.',
            targetTab: 'vehicles',
            targetTabLabel: 'Ir a Flota de Vehículos',
          },
        ],
      },
      {
        type: 'callout',
        tone: 'info',
        title: 'Reportes Ejecutivos e Impresión PDF desde el Panel',
        body: 'Cada módulo crítico (Plantas con PlantReportModal, Estadísticas con generateAnalyticsReportHTML, Vehículos con VehicleReportModal e Inversores con generateInverterBatteryReportHTML) genera vistas A4 limpias sin barras laterales usando iframe aislado (webPrint.ts).',
      },
    ],
  },
  {
    id: 'M02-manual-movil',
    code: 'M02',
    book: 'manuals',
    title: 'Manual de Usuario — App Móvil (Operador y Técnico)',
    subtitle:
      'Operación en campo desde Android, iOS o Web Móvil (:8082): plantas eléctricas, baterías Must y módulo vehicular.',
    audiences: ['operator', 'all'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/presentation/screens/MainApp.tsx',
      'src/presentation/screens/tabs/DashboardTab.tsx',
      'src/presentation/screens/tabs/OutagesTab.tsx',
      'src/presentation/screens/tabs/ServicesTab.tsx',
      'src/presentation/components/battery/MobileBatteryTab.tsx',
      'src/presentation/components/vehicle/VehicleDashboardTab.tsx',
      'src/presentation/components/vehicle/VehicleWalletTab.tsx',
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'La aplicación móvil está diseñada para uso rápido en campo con alto contraste bajo luz solar directa y modo oscuro real. Al iniciar sesión en AuthScreen, el operador o técnico ve únicamente las plantas asignadas a su perfil y, en la barra inferior de módulos, puede alternar entre Planta, Baterías Must y Vehículo (este último aparece automáticamente si el Superusuario le asignó al menos un vehículo).',
        ],
      },
      {
        type: 'table',
        title: 'Módulos disponibles en la App Móvil',
        headers: ['Modo Modular', 'Pestañas internas', 'Qué hace el operador / técnico'],
        rows: [
          ['Planta (Grupos Electrógenos)', 'Planta · Cortes · Servicio · Historial · Perfil', 'Lee horas de servicio restantes, actualiza horómetro, inicia/cierra cortes de red, registra mantenimientos sin costo y cambia entre plantas asignadas.'],
          ['Baterías Must', 'MobileBatteryTab (Resumen + Bitácora + Captura)', 'Selecciona inversor Must, ingresa % SoC (presets 100/85/70/50/25/15), voltaje DC, ciclos BMS, modo de carga y sube fotografía de la pantalla.'],
          ['Vehículo (Solo si asignado)', 'Vehículo · Servicios · Billetera · Historial · Perfil', 'Consulta desgaste predictivo de hasta 20 subsistemas en km, actualiza odómetro, carga combustible (litros + USD) y muestra documentos legales en pantalla completa.'],
        ],
      },
      {
        type: 'steps',
        title: 'Operativa rápida en campo — Planta Eléctrica y Cortes',
        steps: [
          {
            title: '1. Actualizar Horómetro al iniciar o terminar jornada',
            detail: 'En la pestaña "Planta" o usando el botón central rápido (+), ingresa la lectura actual del contador horario. El sistema calcula el delta de horas operadas y recalcula la barra de vida útil hasta el próximo mantenimiento (200h o 250h).',
          },
          {
            title: '2. Reportar un Corte Eléctrico en vivo',
            detail: 'Pulsa el indicador de corte eléctrico para registrar la hora exacta de falla de Corpoelec. Al regresar el fluido eléctrico, pulsa finalizar para cerrar la duración en minutos y dejar constancia de tu nombre como responsable.',
          },
          {
            title: '3. Registrar un Mantenimiento Preventivo',
            detail: 'En "Servicio", selecciona el tipo (Aceite 15W-40, Filtro de Aceite, Filtro de Combustible/Trampa, Filtro de Aire, Refrigerante, Batería, Correas, Válvulas o Inspección General), confirma el horómetro y guarda sin montos financieros.',
          },
        ],
      },
      {
        type: 'steps',
        title: 'Operativa rápida — Baterías Must LP1600 y Billetera Vehicular',
        steps: [
          {
            title: 'Reportar % SoC diario del banco Must LP1600',
            detail: 'Cambia al selector "Baterías Must", elige la sede/inversor, toca el botón de reporte diario, selecciona el % de carga, voltaje DC, modo operativo (Flotación, Carga Solar, Carga Red/Gen, Descarga o Falla BMS) y adjunta foto de evidencia de pantalla.',
          },
          {
            title: 'Mostrar Billetera Legal en alcabalas o inspecciones',
            detail: 'Si tienes un vehículo asignado, entra a "Vehículo -> Billetera". Las tarjetas apiladas muestran Carnet de Circulación, Título de Propiedad, RCV, Licencia y Certificado Médico Vial con semáforo de vigencia y zoom de imagen.',
          },
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Recuperación de contraseña y modo sin conexión',
        body: 'Si olvidaste tu clave, usa "¿Olvidaste tu contraseña?" en AuthScreen (ForgotPasswordModal) y abre siempre el correo más reciente de Supabase. Si trabajas en zonas sin señal, AsyncStorage conserva la caché local de lectura.',
      },
    ],
  },
  {
    id: 'M03-manual-instalacion-operacion',
    code: 'M03',
    book: 'manuals',
    title: 'Manual Técnico: Instalación, Despliegue y Troubleshooting',
    subtitle:
      'Configuración de entorno (.env), inicialización de base de datos Supabase, servidor de medios, aaPanel, Vercel, EAS y diagnóstico.',
    audiences: ['developer', 'superadmin'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      '.env.example',
      'AAPANEL_DEPLOY.md',
      'server.js',
      'vercel.json',
      'eas.json',
      'scripts/setupEdvDatabase.js',
      'scripts/mediaServer.js',
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'EDV Monitor combina un cliente Expo/React Native (web y móvil) con PostgreSQL/Auth/Realtime en Supabase y un servidor Node.js ligero para servir el build web compilado (dist/) y almacenar imágenes locales en /uploads/.',
        ],
      },
      {
        type: 'table',
        title: 'Variables de entorno (.env)',
        headers: ['Variable', 'Alcance', 'Default / Ejemplo', 'Propósito'],
        monoCols: [0, 2],
        rows: [
          ['EXPO_PUBLIC_SUPABASE_URL', 'Cliente (Web/Móvil)', 'https://your-project.supabase.co', 'URL del proyecto Supabase (Auth, REST, Realtime)'],
          ['EXPO_PUBLIC_SUPABASE_ANON_KEY', 'Cliente (Web/Móvil)', 'eyJhbGciOi...', 'Clave pública anon de Supabase protegida por RLS'],
          ['EXPO_PUBLIC_MEDIA_UPLOAD_URL', 'Cliente en Dev', 'http://localhost:8085', 'URL del servidor de imágenes cuando corre Metro en :8081/:8082'],
          ['DATABASE_URL', 'Solo Servidor/Scripts', 'postgresql://postgres:...@...', 'Conexión directa PostgreSQL usada únicamente por scripts/*.js'],
          ['PORT', 'Servidor Node prod', '8081', 'Puerto HTTP donde escucha server.js en aaPanel / VPS'],
          ['MEDIA_PORT', 'Servidor Media dev', '8085', 'Puerto donde escucha scripts/mediaServer.js en desarrollo'],
          ['UPLOAD_DIR', 'Servidor Media', './uploads', 'Directorio persistente donde se guardan fotos y manuales PDF'],
        ],
      },
      {
        type: 'code',
        title: 'Secuencia de instalación e inicialización de Supabase',
        language: 'bash',
        code: `# 1. Instalar dependencias y preparar .env
npm install
cp .env.example .env

# 2. Crear esquema base de plantas, usuarios y RPC en Supabase
npm run db:migrate
node scripts/setupGeneratorTables.js

# 3. Crear tablas de Flota Vehicular e Inversores Must LP1600
node scripts/setupVehiclesTables.js
npm run db:inverters

# 4. Configurar auditoría legal, buckets y políticas RLS
npm run db:docs
npm run db:rls
npm run db:check`,
      },
      {
        type: 'code',
        title: 'Comandos de desarrollo y compilación',
        language: 'bash',
        code: `# Desarrollo local en paralelo (3 terminales)
npm run media:server   # API de imágenes local en http://localhost:8085
npm run web:8081       # Panel Web Administrativo en http://localhost:8081
npm run mobile:8082    # App Móvil en http://localhost:8082

# Compilación y producción unificada
npm run build          # Genera el bundle estático en dist/ (expo export -p web)
npm run serve          # Levanta server.js en :8081 sirviendo dist/ + /api/uploads + /uploads/*

# Calidad de código
npm run lint           # expo lint
npx tsc --noEmit       # Verificación estricta de TypeScript`,
      },
      {
        type: 'kvList',
        title: 'Opciones de despliegue en producción',
        items: [
          {
            key: 'aaPanel Método 1 (Estático)',
            value: 'Document Root = /www/wwwroot/monitor-edv/dist con Nginx try_files $uri $uri/ /index.html;',
          },
          {
            key: 'aaPanel Método 2 (Node.js)',
            value: 'Node.js Project Manager ejecutando server.js en puerto 8081 (sirve dist/ y /api/uploads en el mismo origen).',
          },
          {
            key: 'Vercel (Web)',
            value: 'Configurado en vercel.json: buildCommand="npm run build", outputDirectory="dist", rewrites SPA y headers nosniff/DENY/XSS.',
          },
          {
            key: 'EAS Build (Android / iOS)',
            value: 'Perfiles en eas.json: development (devClient), preview (APK interno) y production (App Bundle AAB).',
          },
        ],
      },
      {
        type: 'table',
        title: 'Troubleshooting (Diagnóstico rápido en operación)',
        headers: ['Síntoma', 'Causa probable', 'Qué revisar / Solución'],
        monoCols: [2],
        rows: [
          [
            'Error al subir foto desde Web :8081 o Móvil :8082',
            'Servidor de medios :8085 apagado o ruta inaccesible',
            'Ejecutar npm run media:server y verificar GET /api/uploads/health',
          ],
          [
            'Error 401 Unauthorized al sincronizar con Supabase',
            'Token JWT residual o de otro proyecto en localStorage',
            'MotoContext purga sb-* y @edv_auth automáticamente; recargar y autenticar',
          ],
          [
            'Falla subida por tamaño o formato de imagen',
            'Archivo > 15 MB o MIME fuera de JPG/PNG/WEBP/GIF',
            'Comprimir o usar PNG/JPG; revisar MAX_BODY_BYTES en mediaUploadHandler.js',
          ],
          [
            'El usuario móvil no ve la pestaña Vehículo',
            'No tiene vehículos asignados en public.vehicles',
            'En Panel Web -> Usuarios o Flota de Vehículos, asignar usuario al vehículo',
          ],
          [
            'No abre el Manual Must LP1600 PDF',
            'Falta el archivo en uploads/manuals/ o assets/documentation/MUST/',
            'Verificar uploads/manuals/Must-LP1600-LiFePO4-Manual.pdf y fallback en mediaUploadHandler.js',
          ],
          [
            'Las fuentes no cargan en web o muestran sistema',
            'Bloqueo de fonts.gstatic.com o FontObserver timeout',
            'Revisar src/app/+html.tsx y conectividad HTTPS hacia Google Fonts',
          ],
        ],
      },
    ],
  },

  // =========================================================================
  // BOOK 3: DOCUMENTACIÓN TÉCNICA DEL CÓDIGO (POR CAPAS)
  // =========================================================================
  {
    id: 'C01-arquitectura',
    code: 'C01',
    book: 'code',
    title: 'Arquitectura y Topología del Sistema',
    subtitle:
      'Cómo encajan el Panel Web, la App Móvil, Supabase y el Servidor de Medios, junto con los flujos principales.',
    audiences: ['developer', 'all'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/app/_layout.tsx',
      'src/app/index.tsx',
      'src/presentation/context/MotoContext.tsx',
      'server.js',
      'scripts/mediaUploadHandler.js',
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'EDV Monitor sigue una arquitectura modular por capas inspirada en Clean Architecture dentro de un proyecto Expo Router universal (Web + Android + iOS). Una sola base de código sirve dos experiencias diferenciadas mediante isWebPlatform(): la consola administrativa completa en escritorio/web y la app operativa ligera en campo.',
        ],
      },
      {
        type: 'diagram',
        title: 'Topología en ejecución (Desarrollo vs Producción)',
        ascii: `                 +----------------------------------------+
                 |        CLIENTES EXPO / REACT 19        |
                 +-------------------+--------------------+
                                     |
          +--------------------------+--------------------------+
          v                                                     v
+-------------------+                                 +-------------------+
|  PANEL WEB (:8081)|                                 | APP MOVIL (:8082) |
|  AdminDashboard   |                                 | MainApp (Native/  |
|  11 pestanas + PDF|                                 | Web Mobile Shell) |
+---------+---------+                                 +---------+---------+
          |                                                     |
          +--------------------------+--------------------------+
                                     |
          +--------------------------+--------------------------+
          v                          v                          v
+--------------------+    +--------------------+    +--------------------+
| SUPABASE CLOUD     |    | MEDIA SERVER       |    | SERVICIOS EXTERNOS |
| - Auth (JWT/OTP)   |    | - Prod: server.js  |    | - FormSubmit (SOS) |
| - PostgreSQL + RLS |    |   (:8081 mismo     |    | - ipify (Auditoria |
| - Realtime 13 tbls |    |   origen)          |    |   legal RGPD)      |
| - Storage Buckets  |    | - Dev: :8085       |    |                    |
+--------------------+    |   /api/uploads     |    +--------------------+
                          |   /uploads/*       |
                          +--------------------+`,
      },
      {
        type: 'diagram',
        title: 'Flujo 1: Inicio, detección de plataforma y recuperación de clave',
        ascii: `app/_layout.tsx (Montserrat + ThemeProvider + MotoProvider)
  -> app/index.tsx (checkIsRecoveryInitial + Supabase getSession + Deep Links)
     -> CorporatePreloadScreen (1.5s minWait + carga cache AsyncStorage)
        -> Si es recovery (#access_token / ?code=): AuthScreen -> ForgotPasswordModal
        -> Si isWebPlatform() y sin sesion: LandingScreen -> AuthScreen -> AdminDashboard
        -> Si movil y sin sesion: AuthScreen -> MainApp (Planta | Baterias | Vehiculo)`,
      },
      {
        type: 'diagram',
        title: 'Flujo 2: Sincronización en vivo y subida de imágenes locales',
        ascii: `Mutacion en Web o Movil (ej. addBatteryReport / startOutage / saveVehicle)
  1. Actualizacion optimista inmediata en React State + AsyncStorage
  2. Si incluye imagen (ImageUploader / ImagePicker):
     -> compressWebImageDataUrl (1280px, JPEG 0.8)
     -> POST /api/uploads { dataBase64, folder, fileName }
     -> Guarda en /uploads/<folder>/<YYYY-MM-DD>/<slug>.jpg -> retorna relativePath
  3. Upsert/Insert en Supabase PostgreSQL
  4. Supabase Realtime emite postgres_changes en 13 tablas -> scheduleSync(250ms)
  5. Polling de respaldo cada 15s + window focus / AppState active`,
      },
      {
        type: 'table',
        title: 'Dirección de dependencias entre capas',
        headers: ['Capa', 'Carpeta', 'Puede importar de', 'Responsabilidad'],
        monoCols: [1, 2],
        rows: [
          ['Dominio', 'src/domain/**', 'src/constants/**, src/domain/**', 'Entidades puras y cálculo analítico (fleetAnalytics)'],
          ['Constantes y Catálogos', 'src/constants/**, src/data/**', 'src/domain/entities/**, assets/**', 'Colores EDV, intervalos, presets Must, specs, textos legales'],
          ['Servicios', 'src/services/**', 'src/data/**, src/constants/**', 'Media local /uploads, Auth recovery, SOS email, auditoría legal'],
          ['Contexto y Estado', 'src/presentation/context/**', 'domain, data, constants, services', 'MotoContext (sync/CRUD/Realtime) y ThemeContext'],
          ['Presentación UI', 'src/presentation/components/**, screens/**', 'context, domain, constants, services, utils', 'AdminDashboard, secciones web, tabs móviles y modales'],
          ['Operación y Scripts', 'scripts/**, server.js, supabase/**', 'Node.js + pg + dotenv', 'Migraciones SQL, verificación RLS y servidor HTTP/Media'],
        ],
      },
    ],
  },
  {
    id: 'C02-mapa-repositorio',
    code: 'C02',
    book: 'code',
    title: 'Mapa del Repositorio y Árbol de Carpetas',
    subtitle:
      'Ubicación física de cada módulo, archivo clave y zonas sensibles que requieren coordinación antes de modificar.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: ['package.json', 'tsconfig.json', 'app.json'],
    blocks: [
      {
        type: 'diagram',
        title: 'Árbol comentado de edv-monitor',
        ascii: `edv-monitor/
├─ src/
│  ├─ app/                         Entrypoints Expo Router (_layout.tsx, index.tsx, +html.tsx)
│  ├─ constants/
│  │  ├─ colors.ts                 Paleta oficial EDV (LightTheme / DarkTheme)
│  │  ├─ config.ts                 Gateway ENV congelado (EXPO_PUBLIC_*)
│  │  ├─ telemetry.ts              Intervalos y desgaste de plantas (horas)
│  │  ├─ vehicleTelemetry.ts       Desgaste de motos y carros (kilómetros)
│  │  └─ inverterBattery.ts        Presets Must PV1800/PH1800/EP3000 y bancos LP1600
│  ├─ data/
│  │  ├─ supabaseClient.ts         Cliente Supabase con MockWebSocket SSR guard
│  │  ├─ catalog.ts / vehicleCatalog.ts / specs.ts   Catálogos y fichas técnicas OEM
│  │  ├─ documentationCatalog.ts   Registro vivo de manuales y documentación técnica
│  │  └─ legal/                    Textos y versiones de Términos, Privacidad y Cookies
│  ├─ domain/
│  │  ├─ entities/                 Generator.ts, Vehicle.ts, InverterBattery.ts, Moto.ts
│  │  └─ analytics/fleetAnalytics.ts  Motor puro de KPIs, comparativas y CSV
│  ├─ presentation/
│  │  ├─ context/                  MotoContext.tsx (estado + sync) y ThemeContext.tsx
│  │  ├─ screens/                  LandingScreen, AuthScreen, MainApp, tabs/*
│  │  ├─ components/               MobileNavigationDrawer.tsx, TutorialModal.tsx
│  │  ├─ components/web/           AdminDashboard + secciones + plantillas A4 PDF
│  │  ├─ components/vehicle/       Dashboard, Services, Wallet, History, Modals
│  │  ├─ components/battery/       MobileBatteryTab.tsx
│  │  └─ utils/                    platformMode.ts, outageActor.ts, webPrint.ts
│  └─ services/                    localMediaService, authRecoveryService, emergencyService, legalConsentService
├─ scripts/                        setupEdvDatabase, setupVehiclesTables, setupInverterBatteryTables, mediaServer, mediaUploadHandler, setupRLS, checkRLS
├─ supabase/schema.sql             Esquema maestro SQL + RPC + triggers + seed inicial
├─ assets/documentation/           Manuales PDF OEM (Must LP1600, Blue Power C35/C55)
├─ uploads/                        Almacenamiento persistente en disco (/uploads/<folder>/<fecha>/)
├─ server.js                       Servidor HTTP de producción para aaPanel (:8081)
└─ vercel.json / eas.json          Configuración de Vercel y builds nativos EAS`,
      },
      {
        type: 'table',
        title: 'Zonas sensibles — qué cuidar antes de editar',
        headers: ['Zona', 'Motivo de precaución'],
        monoCols: [0],
        rows: [
          ['src/presentation/utils/platformMode.ts', 'Controla la separación Web (:8081) vs Móvil (:8082); un error altera la navegación de toda la app.'],
          ['src/constants/config.ts y .env', 'Nunca agregar DATABASE_URL ni claves secretas con prefijo EXPO_PUBLIC_.'],
          ['scripts/mediaUploadHandler.js', 'Contiene validación de MIME, límite 15 MB y guardia anti path-traversal sobre UPLOAD_DIR.'],
          ['supabase/schema.sql y scripts/setup*.js', 'Define RPC admin_create_or_update_user (pgcrypto) y políticas RLS; validar con npm run db:check.'],
          ['src/app/+html.tsx', 'Inyecta @font-face de Montserrat y estilos base web; afecta toda la tipografía del bundle dist/.'],
          ['src/constants/colors.ts', 'Tokens oficiales derivados de PALETAEDV.jpg; cualquier cambio impacta contraste AA web/móvil.'],
        ],
      },
    ],
  },
  {
    id: 'C03-entrypoints',
    code: 'C03',
    book: 'code',
    title: 'Entrypoints y Scripts de Arranque',
    subtitle:
      'Qué archivos y procesos arrancan al ejecutar cada script de package.json o al abrir la URL.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: ['package.json', 'src/app/_layout.tsx', 'src/app/index.tsx', 'server.js'],
    blocks: [
      {
        type: 'table',
        title: 'Scripts de package.json',
        headers: ['Comando', 'Entrypoint', 'Qué ejecuta'],
        monoCols: [0, 1],
        rows: [
          ['npm start', 'expo start', 'Inicia Metro Bundler estándar de Expo'],
          ['npm run web:8081', 'expo start --web --port 8081 -c', 'Panel Web Administrativo en puerto 8081 con caché limpia'],
          ['npm run mobile:8082', 'expo start --web --port 8082 -c', 'Simulador Web de App Móvil en puerto 8082'],
          ['npm run media:server', 'scripts/mediaServer.js', 'Servidor HTTP local de imágenes en puerto 8085 (/api/uploads)'],
          ['npm run build', 'expo export -p web', 'Compila la aplicación web estática en dist/'],
          ['npm run serve', 'server.js', 'Servidor HTTP de producción en :8081 (dist/ + /api/uploads + /uploads/*)'],
          ['npm run lint', 'expo lint', 'Linting ESLint oficial de Expo'],
          ['npm run db:migrate', 'scripts/setupEdvDatabase.js', 'Ejecuta supabase/schema.sql contra DATABASE_URL'],
          ['npm run db:inverters', 'scripts/setupInverterBatteryTables.js', 'Crea inverter_systems, battery_percentage_reports y bucket'],
          ['npm run db:reception', 'scripts/setupReceptionTables.js', 'Crea radio_programs, reception_entries, rol recepcion y bucket reception-docs'],
          ['npm run db:docs / db:rls / db:check', 'setupDocs.js / setupRLS.js / checkRLS.js', 'Configura tablas legales/docs, blindaje RLS y auditoría de políticas'],
        ],
      },
      {
        type: 'code',
        title: 'Secuencia de arranque en src/app/_layout.tsx y src/app/index.tsx',
        language: 'tsx',
        code: `// 1. _layout.tsx: carga fuentes Montserrat (400..800), silencia timeout rejects en web
<ThemeProvider>
  <MotoProvider>
    <InnerLayout /> // StatusBar + Stack headerShown: false
  </MotoProvider>
</ThemeProvider>

// 2. index.tsx (HomeScreen):
// - checkIsRecoveryInitial() detecta #access_token, ?type=recovery o ?code=
// - supabase.auth.getSession() + onAuthStateChange() + Linking listeners
// - CorporatePreloadScreen mínimo 1.5s mientras carga isLoaded
// - Si isWeb && !isLoggedIn: LandingScreen -> AuthScreen
// - Si !isWeb && !isLoggedIn: AuthScreen
// - Si isLoggedIn: isWeb ? <AdminDashboard /> : <MainApp />`,
      },
    ],
  },
  {
    id: 'C04-base-datos-supabase',
    code: 'C04',
    book: 'code',
    title: 'Base de Datos, Supabase, RLS y Storage',
    subtitle:
      'Esquema completo de tablas PostgreSQL, funciones RPC, triggers, buckets y claves de almacenamiento offline.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'supabase/schema.sql',
      'scripts/setupVehiclesTables.js',
      'scripts/setupInverterBatteryTables.js',
      'scripts/create_legal_consents_table.sql',
      'scripts/setupRLS.js',
    ],
    blocks: [
      {
        type: 'table',
        title: 'Tablas principales en PostgreSQL (schema public)',
        headers: ['Tabla', 'Script / Origen', 'Columnas clave', 'Notas y Relaciones'],
        monoCols: [0, 1, 2],
        rows: [
          ['generators', 'schema.sql', 'id, name, brand, model, capacity_kva, fuel_type, current_hours, service_interval_hours, last_service_hours, status, company_id, department_id', 'Seed inicial: C125 y C75 Blue Power Generation'],
          ['horometer_logs', 'schema.sql', 'id, generator_id FK, user_id, user_email, hours, delta_hours, date, notes', 'ON DELETE CASCADE desde generators; índice (generator_id, date DESC)'],
          ['power_outages', 'schema.sql / setupGeneratorTables.js', 'id, generator_id FK, start_time, end_time, duration_minutes, generator_started, started_by_name, ended_by_user_id, ended_by_name, ended_by_email', 'Trazabilidad completa de apertura y cierre de corte'],
          ['generator_services', 'schema.sql', 'id, generator_id FK, service_type, horometer, date, performed_by, notes', 'Sin columnas de montos o costos por regla de negocio'],
          ['app_users', 'schema.sql / setupVehiclesTables.js', 'id, email UNIQUE, full_name, role, assigned_generator_id, assigned_generator_ids, company_id, department_id, dni, phone, blood_type, license_grade', 'Sincronizada con auth.users vía RPC admin_create_or_update_user'],
          ['companies / departments', 'MotoContext / Supabase', 'id, name, description, image_url, company_type (general|radio), company_id', 'Sub-panel corporativo con parrilla radial si company_type="radio"'],
          ['vehicles', 'setupVehiclesTables.js', 'id, brand, model, year, plate, vehicle_type, current_odometer, status, assigned_user_id, assigned_user_email, driver_*', 'Índice en assigned_user_id y assigned_user_email'],
          ['vehicle_services', 'setupVehiclesTables.js', 'id, vehicle_id, type, date, odometer, cost_usd, liters, performed_by, notes', 'Cubre 20+ componentes y recargas type="fuel"'],
          ['vehicle_odometer_logs', 'setupVehiclesTables.js', 'id, vehicle_id, odometer, delta_km, date, notes', 'Historial de kilometraje con cálculo de delta'],
          ['vehicle_documents', 'setupVehiclesTables.js', 'id, vehicle_id, doc_category, title, doc_number, issue_date, expiry_date, is_permanent, image_url', 'Billetera Legal (vehicle vs driver)'],
          ['inverter_systems', 'setupInverterBatteryTables.js', 'id, name, brand, inverter_model, inverter_capacity_kw, battery_model, system_voltage (24|48), battery_count, unit_capacity_ah, total_capacity_kwh, current_soc_pct, current_cycles', 'Default MUST LP1600 51.2V 200Ah, 6000 ciclos'],
          ['battery_percentage_reports', 'setupInverterBatteryTables.js', 'id, inverter_id FK, report_date, reported_at, soc_pct, cycles_count, voltage_v, charge_mode, load_pct, power_watts, temperature_c, module_readings JSONB, evidence_image_url', 'Reporte diario SoC con desglose por módulo'],
          ['radio_programs', 'setupReceptionTables.js', 'id, company_id, department_id, name, start_time, end_time, days_label, schedule_label, host_name, is_active', 'Parrilla radial administrada por Superadmin dentro de la empresa/dpto de radio'],
          ['reception_entries', 'setupReceptionTables.js', 'id, visit_category, visitor_full_name, visitor_dni, program_id, program_name, guest_count, program_guests JSONB, entry_date, entry_at, exit_at, attendance_status, attended', 'Asistencia y recepción: invitados (1 o varios), servicios colectivos y documentos extraviados'],
          ['legal_consents', 'create_legal_consents_table.sql / setupRLS.js', 'id, user_id, email, terms_accepted, terms_version, privacy_accepted, cookies_acknowledged, ip_address, device_info JSONB', 'Inmutable bajo RLS: solo INSERT y SELECT propio'],
          ['documents / motos / service_records', 'setupDocs.js / setupSupabase.js', 'user_id UUID FK auth.users', 'Tablas legadas de Garage personal protegidas por auth.uid() = user_id'],
        ],
      },
      {
        type: 'kvList',
        title: 'RPC, Triggers y Buckets de Storage',
        items: [
          {
            key: 'Trigger on_auth_user_created_auto_confirm',
            value: 'Ejecuta handle_auto_confirm_user() BEFORE INSERT en auth.users para autoconfirmar email_confirmed_at.',
            mono: true,
          },
          {
            key: 'RPC admin_create_or_update_user',
            value: 'SECURITY DEFINER con pgcrypto (gen_salt("bf", 10)): crea/actualiza auth.users, auth.identities y public.app_users.',
            mono: true,
          },
          {
            key: 'Realtime Publication',
            value: 'supabase_realtime habilitado sobre las 13 tablas operativas para refresco en vivo :8081 <-> :8082.',
          },
          {
            key: 'Storage Buckets',
            value: 'avatars, documents (RLS por carpeta {uid}/), vehicle-docs y battery-reports.',
            mono: true,
          },
        ],
      },
      {
        type: 'table',
        title: 'Claves de caché offline en AsyncStorage',
        headers: ['Clave AsyncStorage', 'Contenido almacenado'],
        monoCols: [0],
        rows: [
          ['@edv_auth_session', 'Sesión local de respaldo para acceso rápido / fallback offline'],
          ['@generators_fleet / @active_generator_id', 'Flota de plantas eléctricas y planta seleccionada'],
          ['@horometer_logs / @power_outages / @generator_services', 'Bitácoras de horómetros, cortes eléctricos y servicios'],
          ['@app_users / @edv_companies / @edv_departments', 'Directorio de usuarios, empresas y departamentos'],
          ['@edv_vehicles / @active_vehicle_id', 'Flota vehicular y unidad activa del usuario'],
          ['@edv_vehicle_services / @edv_vehicle_odometers / @edv_vehicle_documents', 'Servicios, combustible, odómetros y Billetera Legal'],
          ['@edv_inverters / @edv_battery_reports', 'Sistemas Must y reportes diarios de % SoC'],
          ['@garage_legal_consent_audit / @garage_latest_legal_consent', 'Auditoría local de consentimientos legales aceptados'],
        ],
      },
    ],
  },
  {
    id: 'C05-estado-contexto',
    code: 'C05',
    book: 'code',
    title: 'Estado Global, Contexto y Sincronización',
    subtitle:
      'Cómo MotoContext y ThemeContext gestionan la caché local, suscripciones Realtime, aislamiento por usuario y temas.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/presentation/context/MotoContext.tsx',
      'src/presentation/context/ThemeContext.tsx',
      'src/constants/colors.ts',
    ],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'La aplicación no utiliza Redux ni Zustand: todo el estado operativo y de sincronización vive en MotoProvider (src/presentation/context/MotoContext.tsx) y la apariencia en ThemeProvider (src/presentation/context/ThemeContext.tsx).',
          'Al montar, MotoProvider hidrata la UI instantáneamente desde AsyncStorage (setIsLoaded(true)) y, solo cuando existe sessionUser activa, abre el canal Supabase Realtime, ejecuta syncFromSupabase() en paralelo con Promise.all sobre 13 tablas y activa un polling de respaldo cada 15 segundos.',
        ],
      },
      {
        type: 'code',
        title: 'Patrón de deduplicación y cola en MotoContext.tsx',
        language: 'ts',
        code: `// Evita re-renders innecesarios y escrituras repetidas en AsyncStorage
const commitIfChanged = <T,>(
  key: string,
  storageKey: string,
  nextData: T,
  setter: React.Dispatch<React.SetStateAction<T>>
) => {
  const json = JSON.stringify(nextData);
  if (lastSyncHashesRef.current[key] === json) return false;
  lastSyncHashesRef.current[key] = json;
  setter(nextData);
  AsyncStorage.setItem(storageKey, json).catch(() => {});
  return true;
};

// Debounce de eventos Realtime / focus / AppState active
const scheduleSync = (delayMs = 250) => {
  if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
  syncDebounceRef.current = setTimeout(() => syncFromSupabase(), delayMs);
};`,
      },
      {
        type: 'table',
        title: 'Propiedades derivadas clave de MotoContext',
        headers: ['Propiedad / Método', 'Tipo / Contrato', 'Comportamiento'],
        monoCols: [0],
        rows: [
          ['currentUser', 'User + role + company + pilot fields', 'Resuelve rol desde appUsers (prioridad) o sessionUser.user_metadata'],
          ['isSuperUser', 'boolean', 'true si currentUser.role === "superadmin"'],
          ['userGenerators', 'Generator[]', 'Superadmin ve toda la flota; operador/técnico ve solo assignedGeneratorIds o company/dept'],
          ['userVehicles / hasAssignedVehicles', 'Vehicle[] / boolean', 'Filtra vehículos por assignedUserId o assignedUserEmail; controla la visibilidad del módulo móvil'],
          ['activeOutage', 'PowerOutage | null', 'Corte eléctrico en curso (!endTime) de activeGenerator'],
          ['syncFromSupabase()', 'Promise<void>', 'Consulta paralela a 13 tablas; si detecta 401/JWT inválido purga tokens locales'],
        ],
      },
    ],
  },
  {
    id: 'C06-dominio-constantes',
    code: 'C06',
    book: 'code',
    title: 'Dominio, Entidades, Constantes y Analítica',
    subtitle:
      'Modelos TypeScript, intervalos de desgaste por horas y kilómetros, presets Must LP1600 y motor estadístico fleetAnalytics.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/domain/entities/Generator.ts',
      'src/domain/entities/Vehicle.ts',
      'src/domain/entities/InverterBattery.ts',
      'src/constants/telemetry.ts',
      'src/constants/vehicleTelemetry.ts',
      'src/constants/inverterBattery.ts',
      'src/domain/analytics/fleetAnalytics.ts',
    ],
    blocks: [
      {
        type: 'table',
        title: 'Entidades y constantes de dominio',
        headers: ['Archivo', 'Exportaciones principales', 'Reglas incorporadas'],
        monoCols: [0, 1],
        rows: [
          ['entities/Generator.ts', 'Generator, HorometerRecord, PowerOutage, GeneratorService, AppUser, Company, Department', 'FuelType: diesel | gasolina | gas; GeneratorStatus: standby | running | maintenance | offline'],
          ['entities/Vehicle.ts', 'Vehicle, VehicleServiceRecord, VehicleOdometerRecord, VehicleDocument', 'VehicleType: moto | car; VehicleDocCategory: vehicle | driver'],
          ['entities/InverterBattery.ts', 'InverterSystem, BatteryPercentageReport, BatteryModuleReading', 'InverterSystemVoltage: 24 | 48; BatteryChargeMode: float_standby | charging_solar | charging_grid | discharging | fault'],
          ['constants/telemetry.ts', 'GENERATOR_COMPONENT_LIFESPAN_HOURS, calculateWearPercentage, getServiceStatus', 'Aceite/Filtro 200h, Combustible 250h, Aire 300h, Refrigerante/Batería 1000h; aviso <=25h, vencido <=0h'],
          ['constants/vehicleTelemetry.ts', 'MOTO_COMPONENT_LIFESPAN_KM, CAR_COMPONENT_LIFESPAN_KM, getVehicleComponents', 'Moto aceite 3,000 km vs Carro 7,500 km; correa de tiempo 45,000 km; aviso <=15%'],
          ['constants/inverterBattery.ts', 'MUST_INVERTER_PRESETS, MUST_LP1600_PRESETS, getBatteryHealthTone, getExpectedVoltageRange', 'Presets Must 3.2–6kW, bancos LP1600 24V/48V, 6,000 ciclos, rangos 42–60V (48V) y 21–30V (24V)'],
          ['analytics/fleetAnalytics.ts', 'computeFleetAnalytics, buildAnalyticsCsv, formatMinutesDuration', 'Agrega métricas por período (all, 7d, 30d, month, 90d), empresa, planta, departamento y franja horaria'],
        ],
      },
      {
        type: 'code',
        title: 'Cálculo puro de desgaste (Plantas vs Vehículos)',
        language: 'ts',
        code: `// Plantas eléctricas (horas): src/constants/telemetry.ts
calculateWearPercentage(currentHours, lastServiceHours, intervalHours = 200)
// <= 0h restantes -> critical ('SERVICIO VENCIDO')
// <= 25h restantes -> warning ('SERVICIO PRÓXIMO')

// Vehículos (kilómetros): src/constants/vehicleTelemetry.ts
calculateVehicleWearPercentage(currentOdo, lastChangeOdo, component, isCar)
// <= 0% -> critical ('SERVICIO VENCIDO')
// <= 15% -> warning ('SERVICIO PRÓXIMO')`,
      },
    ],
  },
  {
    id: 'C07-servicios-media',
    code: 'C07',
    book: 'code',
    title: 'Servicios y Servidor Local de Medios',
    subtitle:
      'Almacenamiento de imágenes en disco /uploads, recuperación Auth, despacho de emergencias SOS y trazabilidad legal.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/services/localMediaService.ts',
      'scripts/mediaUploadHandler.js',
      'scripts/mediaServer.js',
      'src/services/authRecoveryService.ts',
      'src/services/emergencyService.ts',
      'src/services/legalConsentService.ts',
    ],
    blocks: [
      {
        type: 'table',
        title: 'Contratos del Servidor de Medios (/api/uploads y /uploads/*)',
        headers: ['Endpoint', 'Método', 'Seguridad y Límites', 'Respuesta / Comportamiento'],
        monoCols: [0, 1],
        rows: [
          ['/api/uploads/health', 'GET', 'Público / CORS *', '{ ok: true, service: "edv-local-media-storage", uploadRoot, publicPrefix }'],
          ['/api/uploads', 'POST', 'Máx. 15 MB JSON, MIME allowlist (JPG/PNG/WEBP/GIF), carpetas permitidas', 'Guarda en /uploads/<folder>/<YYYY-MM-DD>/<slug>-<ts>-<rand>.<ext>; devuelve 201 { relativePath }'],
          ['/uploads/*', 'GET', 'Guard path-traversal sobre UPLOAD_DIR; ?download=1 para attachment', 'Sirve imagen/PDF con Cache-Control immutable; fallback manuals/ -> assets/documentation/MUST/'],
        ],
      },
      {
        type: 'kvList',
        title: 'Carpetas permitidas en ALLOWED_FOLDERS y servicios auxiliares',
        items: [
          {
            key: 'ALLOWED_FOLDERS',
            value: 'battery-reports, inverters, plants, companies, departments, vehicles, vehicle-docs, manuals, general',
            mono: true,
          },
          {
            key: 'localMediaService.ts',
            value: 'Sonda automática same-origin (prod) o :8085 (dev :8081/:8082); comprime en canvas web a maxWidth=1280, JPEG 0.8.',
          },
          {
            key: 'authRecoveryService.ts',
            value: 'resetPasswordForEmail con CANONICAL_APP_URL, verifyOtp, updatePilotPassword, parseo de hash/code y cleanUrlHash().',
          },
          {
            key: 'emergencyService.ts',
            value: 'dispatchEmergencyEmail() envía POST JSON a FormSubmit con coordenadas GPS, enlace Google Maps, grupo sanguíneo y odómetro.',
          },
          {
            key: 'legalConsentService.ts',
            value: 'Consulta IP (ipify) y Device info, persiste auditoría en AsyncStorage y tabla inmutable legal_consents.',
          },
        ],
      },
    ],
  },
  {
    id: 'C08-panel-web',
    code: 'C08',
    book: 'code',
    title: 'Panel Web Administrativo y Plantillas PDF',
    subtitle:
      'Componentes de src/presentation/components/web/, breakpoints responsivos y sistema de impresión A4.',
    audiences: ['developer', 'superadmin'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/presentation/components/web/AdminDashboard.tsx',
      'src/presentation/components/web/DocumentationSection.tsx',
      'src/presentation/components/web/documentationPrintTemplate.ts',
      'src/presentation/components/web/PlantReportModal.tsx',
      'src/presentation/components/web/VehicleReportModal.tsx',
      'src/presentation/components/web/analyticsPrintTemplate.ts',
      'src/presentation/components/web/inverterPrintTemplate.ts',
      'src/presentation/utils/webPrint.ts',
    ],
    relatedTabs: [{ id: 'documentation', label: 'Documentación' }],
    blocks: [
      {
        type: 'table',
        title: 'Breakpoints y comportamiento del Shell Web',
        headers: ['Ancho de pantalla', 'Clasificación', 'Sidebar y Layout'],
        monoCols: [0],
        rows: [
          ['>= 1024 px', 'isWide (Desktop)', 'Sidebar lateral estática de 250 px con iconos + etiquetas completas'],
          ['768 - 1023 px', 'isTablet', 'Sidebar compacta de 70 px solo con iconos; contenido fluido'],
          ['< 768 px', 'isMobile', 'Sidebar oculta; botón hamburguesa en Topbar abre mobileDrawerOverlay de 250 px'],
        ],
      },
      {
        type: 'table',
        title: 'Inventario de componentes Web (src/presentation/components/web/)',
        headers: ['Componente / Módulo', 'Responsabilidad', 'Dependencias clave'],
        monoCols: [0, 2],
        rows: [
          ['AdminDashboard.tsx', 'Shell principal, 11 pestañas, CRUD de usuarios/plantas/cortes/empresas y modales', 'MotoContext, ThemeContext, secciones hijas'],
          ['AnalyticsDashboardSection.tsx', 'Estadísticas por período, ranking empresas, comparativa 1 a 1, export CSV y reporte A4', 'fleetAnalytics.ts, analyticsPrintTemplate.ts, webPrint.ts'],
          ['VehiclesSection.tsx', 'Gestión de motos/carros, asignación piloto, gastos combustible, Billetera Legal', 'vehicleCatalog, vehicleTelemetry, VehicleReportModal'],
          ['InverterBatterySection.tsx', 'Sistemas Must + bancos LP1600, reportes diarios SoC, desglose modular, CSV/PDF', 'inverterBattery.ts, inverterPrintTemplate.ts, ImageUploader'],
          ['DocumentationSection.tsx', 'Centro de documentación viva, manuales, búsqueda por rol, copiar código y descargas PDF', 'documentationCatalog.ts, documentationPrintTemplate.ts'],
          ['ImageUploader.tsx', 'Selector web/nativo, subida a /api/uploads y soporte de presets', 'localMediaService.ts'],
          ['PlantReportModal.tsx / VehicleReportModal.tsx', 'Modales ejecutivos con vista previa e impresión A4 aislada', 'webPrint.ts / iframe oculto'],
          ['webPrint.ts', 'escapeHtml, resolveAssetAsDataUri y printStandaloneHtml vía iframe oculto', 'DOM window/document (guard Platform.OS === "web")'],
        ],
      },
    ],
  },
  {
    id: 'C09-app-movil-publico',
    code: 'C09',
    book: 'code',
    title: 'App Móvil Multi-Módulo y Superficies Públicas',
    subtitle:
      'Estructura de MainApp.tsx, tabs móviles, módulo de baterías Must, módulo vehicular y pantallas públicas de acceso.',
    audiences: ['developer', 'operator'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'src/presentation/screens/MainApp.tsx',
      'src/presentation/components/MobileNavigationDrawer.tsx',
      'src/presentation/components/TutorialModal.tsx',
      'src/presentation/screens/LandingScreen.tsx',
      'src/presentation/screens/AuthScreen.tsx',
      'src/presentation/components/battery/MobileBatteryTab.tsx',
      'src/presentation/components/vehicle/VehicleDashboardTab.tsx',
    ],
    blocks: [
      {
        type: 'table',
        title: 'Pantallas y componentes móviles',
        headers: ['Archivo', 'Rol', 'Notas técnicas'],
        monoCols: [0],
        rows: [
          ['screens/MainApp.tsx', 'Shell móvil con selector modular (Planta · Baterías · Vehículo)', 'Mantiene tabs visitadas montadas con display flex/none para navegación instantánea'],
          ['components/MobileNavigationDrawer.tsx', 'Drawer animado lateral para móvil', 'Conmutador modular, captura rápida de baterías, perfil, tema y apertura de Must LP1600'],
          ['components/TutorialModal.tsx', 'Guía guiada interactiva de onboarding', 'Presenta uso rápido por módulo en primera sesión móvil'],
          ['screens/tabs/DashboardTab.tsx', 'Telemetría de planta activa, cuenta regresiva, corte rápido y horómetro', 'Solo muestra plantas de userGenerators'],
          ['screens/tabs/OutagesTab.tsx', 'Calendario mensual de cortes eléctricos + alta manual/activa', 'Calcula días del mes con lunes = 0'],
          ['screens/tabs/ServicesTab.tsx', 'Registro de mantenimiento preventivo de planta sin montos', '10 tipos de servicio definidos en SERVICE_OPTIONS'],
          ['screens/tabs/HistoryTab.tsx / SpecsTab.tsx', 'Timeline unificada y fichas técnicas de motores/plantas', 'Usa specs.ts (GENERATOR_SPECS_DB)'],
          ['screens/tabs/ProfileTab.tsx', 'Cambio de planta asignada, edición ficha piloto/SOS, tema claro/oscuro, logout', 'Modal cross-platform de cierre de sesión'],
          ['components/battery/MobileBatteryTab.tsx', 'Reporte diario % SoC Must LP1600 con foto a /uploads/battery-reports', 'Filtra inversores por companyId para operadores'],
          ['components/vehicle/*.tsx', 'Dashboard, Servicios/Combustible, Billetera Apple Wallet, Historial, Planning y TechSheet', 'Visible solo cuando hasAssignedVehicles === true'],
          ['screens/LandingScreen.tsx & AuthScreen.tsx', 'Portada pública web y login corporativo + recuperación + modal legal', 'Soporta acceso directo admin y Supabase Auth'],
        ],
      },
    ],
  },
  {
    id: 'C10-seguridad-convenciones',
    code: 'C10',
    book: 'code',
    title: 'Seguridad, Convenciones y Calidad de Código',
    subtitle:
      'Medidas transversales de protección, reglas de tipado, iconografía, tipografía Montserrat y criterios de aceptación.',
    audiences: ['developer'],
    lastUpdated: '2026-12-05',
    sourceFiles: [
      'DESIGN.md',
      'PRODUCT.md',
      'AGENTS.md',
      'vercel.json',
      'scripts/mediaUploadHandler.js',
    ],
    blocks: [
      {
        type: 'table',
        title: 'Controles de seguridad implementados',
        headers: ['Vector', 'Protección aplicada', 'Archivo'],
        monoCols: [2],
        rows: [
          ['Exposición de credenciales DB', 'DATABASE_URL solo en scripts Node; cliente usa ENV congelado EXPO_PUBLIC_*', 'src/constants/config.ts'],
          ['Path traversal en /uploads/*', 'path.resolve() + verificación obligatoria startsWith(uploadRoot + path.sep)', 'scripts/mediaUploadHandler.js'],
          ['Payload o MIME malicioso en subidas', 'Límite duro 15 MB (MAX_BODY_BYTES) y whitelist estricta JPG/PNG/WEBP/GIF', 'scripts/mediaUploadHandler.js'],
          ['XSS en reportes HTML/PDF', 'escapeHtml() aplicado a todo campo interpolado antes de escribir en iframe', 'src/presentation/utils/webPrint.ts'],
          ['Clickjacking / MIME sniffing en Web', 'X-Frame-Options: DENY, X-Content-Type-Options: nosniff, X-XSS-Protection', 'vercel.json'],
          ['Alteración de auditoría legal', 'Tabla legal_consents con políticas RLS solo INSERT/SELECT, sin UPDATE/DELETE', 'scripts/setupRLS.js'],
          ['Tokens JWT obsoletos en navegador', 'Limpieza de sb-* de otros proyectos al iniciar y purga automática ante 401', 'supabaseClient.ts · MotoContext.tsx'],
        ],
      },
      {
        type: 'checklist',
        title: 'Convenciones obligatorias del proyecto (DESIGN.md / AGENTS.md)',
        checklistId: 'code-conventions',
        items: [
          'Tipografía exclusiva Montserrat_* (400, 500, 600, 700, 800); prohibido usar fuentes genéricas de sistema como display.',
          'Iconografía exclusiva con @expo/vector-icons (MaterialIcons y MaterialCommunityIcons); evitar emojis crudos como controles de UI.',
          'Cifras tabulares (fontVariant: ["tabular-nums"]) en KPIs, horómetros, voltajes, odómetros y tablas numéricas.',
          'No usar EXPO_PUBLIC_* para secretos de servidor ni guardar imágenes en base64 dentro de Supabase PostgreSQL.',
          'Ejecutar npm run lint y npx tsc --noEmit antes de dar cualquier cambio por terminado.',
          'Actualizar src/data/documentationCatalog.ts cuando cambie un módulo, entidad, tabla SQL, script o manual.',
        ],
      },
    ],
  },

  // =========================================================================
  // BOOK 4: MANTENIMIENTO Y CONTROL DE CAMBIOS
  // =========================================================================
  {
    id: 'MNT-actualizacion-continua',
    code: 'MNT',
    book: 'changelog',
    title: 'Protocolo de Actualización Continua y Changelog',
    subtitle:
      'Cómo mantener sincronizada la pestaña Documentación y los PDFs descargables con cada evolución de EDV Monitor.',
    audiences: ['developer', 'superadmin'],
    lastUpdated: '2026-12-05',
    sourceFiles: ['src/data/documentationCatalog.ts', 'PRODUCT.md', 'DESIGN.md'],
    relatedTabs: [{ id: 'documentation', label: 'Centro de Documentación' }],
    blocks: [
      {
        type: 'prose',
        paragraphs: [
          'Inspirado en la metodología de documentación viva por capas, este módulo está separado de los datos de negocio pero acoplado estructuralmente a un registro tipado (src/data/documentationCatalog.ts) y a métricas vivas leídas directamente desde MotoContext.',
          'Cada vez que se modifique un módulo del Panel Web, una pantalla de la App Móvil, una tabla de Supabase o un script operativo, sigue el protocolo de 4 pasos y verifica la matriz de cobertura.',
        ],
      },
      {
        type: 'steps',
        title: 'Cómo actualizar la documentación con cada cambio',
        steps: [
          {
            title: '1. Actualizar el catálogo tipado',
            detail: 'Edita src/data/documentationCatalog.ts: actualiza las tablas, flujos o archivos del capítulo correspondiente (M01-M03 o C01-C10) y agrega una nueva entrada en DOC_CHANGELOG con fecha y archivos tocados.',
          },
          {
            title: '2. Verificar nuevas pestañas o manuales OEM',
            detail: 'Si creaste un módulo nuevo en AdminDashboard.tsx o MainApp.tsx, agrégalo a la tabla de inventario de M01/M02 y en C08/C09. Si agregaste un PDF OEM en assets/documentation/, regístralo en DOC_DOWNLOAD_CATALOG.',
          },
          {
            title: '3. Validar calidad estática',
            detail: 'Corre npm run lint y npx tsc --noEmit para confirmar que las referencias de DocTargetTab, bloques y plantillas de impresión compilan sin errores.',
          },
          {
            title: '4. Regenerar los PDFs descargables',
            detail: 'Usa el flujo de generación de PDF (o la exportación A4 integrada) para mantener sincronizados los archivos descargables en /uploads/manuals/.',
          },
        ],
      },
      {
        type: 'checklist',
        title: 'Checklist antes de entregar un cambio o desplegar',
        checklistId: 'pr-release-checklist',
        items: [
          'npm run lint sin errores.',
          'npx tsc --noEmit limpio.',
          'Probado en desktop (>=1024px), tablet (768px) y móvil (<768px) en tema claro y oscuro.',
          'Si cambió el esquema SQL, actualizado script en scripts/ y verificado con npm run db:check.',
          'Si cambiaron componentes o flujos, actualizado src/data/documentationCatalog.ts y DOC_CHANGELOG.',
          'PDFs de documentación regenerados cuando cambien contratos, tablas o manuales.',
        ],
      },
    ],
  },
];

export const DOC_SYNC_MATRIX: DocSyncMapping[] = [
  {
    componentOrArea: 'Panel Web (AdminDashboard + Secciones Web)',
    codePaths: [
      'src/presentation/components/web/AdminDashboard.tsx',
      'src/presentation/components/web/AnalyticsDashboardSection.tsx',
      'src/presentation/components/web/VehiclesSection.tsx',
      'src/presentation/components/web/InverterBatterySection.tsx',
      'src/presentation/components/web/ReceptionSection.tsx',
      'src/presentation/components/web/CompanySubDashboard.tsx',
      'src/presentation/components/web/DocumentationSection.tsx',
    ],
    docChapterIds: ['M01-manual-web', 'C08-panel-web'],
    triggerRule: 'Al agregar o cambiar una pestaña, modal, filtro o reporte PDF/CSV web.',
  },
  {
    componentOrArea: 'App Móvil (MainApp + Tabs + Baterías + Vehículos)',
    codePaths: [
      'src/presentation/screens/MainApp.tsx',
      'src/presentation/screens/tabs/*.tsx',
      'src/presentation/components/battery/MobileBatteryTab.tsx',
      'src/presentation/components/vehicle/*.tsx',
    ],
    docChapterIds: ['M02-manual-movil', 'C09-app-movil-publico'],
    triggerRule: 'Al modificar flujos de campo, selector modular, horómetro, cortes o Billetera.',
  },
  {
    componentOrArea: 'Base de Datos Supabase, RLS y Scripts',
    codePaths: [
      'supabase/schema.sql',
      'scripts/setup*.js',
      'scripts/create_legal_consents_table.sql',
    ],
    docChapterIds: ['C04-base-datos-supabase', 'M03-manual-instalacion-operacion'],
    triggerRule: 'Al agregar tablas, columnas, índices, políticas RLS o buckets Storage.',
  },
  {
    componentOrArea: 'Contexto, Dominio, Constantes y Servicios',
    codePaths: [
      'src/presentation/context/MotoContext.tsx',
      'src/domain/**',
      'src/constants/**',
      'src/services/**',
      'scripts/mediaUploadHandler.js',
    ],
    docChapterIds: ['C05-estado-contexto', 'C06-dominio-constantes', 'C07-servicios-media'],
    triggerRule: 'Al cambiar intervalos, presets Must, sincronización Realtime o reglas de /uploads.',
  },
  {
    componentOrArea: 'Despliegue, Entorno y Seguridad',
    codePaths: ['.env.example', 'AAPANEL_DEPLOY.md', 'server.js', 'vercel.json', 'eas.json'],
    docChapterIds: ['M03-manual-instalacion-operacion', 'C10-seguridad-convenciones'],
    triggerRule: 'Al sumar variables .env, puertos, headers de seguridad o perfiles EAS.',
  },
];

export const DOC_CHANGELOG: DocChangelogEntry[] = [
  {
    version: 'v1.2.0',
    date: '2026-12-19',
    scope: 'Panel Web · Asistencia y Recepción (Radio América / Visitantes)',
    summary:
      'Nuevo módulo de Asistencia y Recepción con rol dedicado recepcion, bitácora de visitantes externos, invitados múltiples por programa de radio, control de cédula obligatoria para servicios colectivos y documentos extraviados, métricas estadísticas y reporte PDF A4.',
    changes: [
      'Agregadas tablas radio_programs y reception_entries con Realtime y Storage reception-docs.',
      'Agregado rol recepcion en AppUserRole con acceso focalizado a Asistencia y Documentación.',
      'Creados Reception.ts, receptionAnalytics.ts, ReceptionSection.tsx y receptionPrintTemplate.ts.',
    ],
    affectedFiles: [
      'src/domain/entities/Reception.ts',
      'src/domain/analytics/receptionAnalytics.ts',
      'src/presentation/components/web/ReceptionSection.tsx',
      'scripts/setupReceptionTables.js',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-05',
    scope: 'Panel Web · Documentación Viva y Manuales',
    summary:
      'Incorporación de la pestaña Documentación en AdminDashboard con manuales de usuario, documentación técnica del código por capas, buscador por rol, matriz de mantenimiento y exportación imprimible A4.',
    changes: [
      'Creado catálogo modular src/data/documentationCatalog.ts con 4 libros (Centro, Manuales, Código, Mantenimiento).',
      'Creado componente DocumentationSection.tsx adaptado a los tokens Dark/Light y tipografía Montserrat de EDV Monitor.',
      'Creada plantilla documentationPrintTemplate.ts para vista previa e impresión A4 / guardar como PDF.',
      'Integrada pestaña "Documentación" en AdminDashboard.tsx (desktop, tablet y drawer móvil).',
    ],
    affectedFiles: [
      'src/data/documentationCatalog.ts',
      'src/presentation/components/web/DocumentationSection.tsx',
      'src/presentation/components/web/documentationPrintTemplate.ts',
      'src/presentation/components/web/AdminDashboard.tsx',
    ],
  },
  {
    version: 'v1.0.4',
    date: '2026-12-04',
    scope: 'Energía · Inversores Must & Baterías LP1600 LiFePO4',
    summary:
      'Módulo completo web y móvil para sistemas Must + bancos LP1600 con almacenamiento local de capturas en /uploads.',
    changes: [
      'Agregadas tablas inverter_systems y battery_percentage_reports con Realtime y Storage.',
      'Agregados InverterBatterySection.tsx, MobileBatteryTab.tsx e inverterPrintTemplate.ts.',
      'Implementado mediaServer.js (:8085) y mediaUploadHandler.js (/api/uploads + fallback a manual Must PDF).',
    ],
    affectedFiles: [
      'src/presentation/components/web/InverterBatterySection.tsx',
      'src/presentation/components/battery/MobileBatteryTab.tsx',
      'scripts/setupInverterBatteryTables.js',
      'scripts/mediaUploadHandler.js',
    ],
  },
  {
    version: 'v1.0.3',
    date: '2026-11-28',
    scope: 'Analítica · Estadísticas Promediales y Comparativas',
    summary:
      'Motor de analítica pura fleetAnalytics.ts, comparativas de cortes por empresa, comparativa 1 a 1 de plantas y reporte A4.',
    changes: [
      'Agregado computeFleetAnalytics() y exportación CSV con BOM UTF-8.',
      'Agregado AnalyticsDashboardSection.tsx y analyticsPrintTemplate.ts con webPrint.ts.',
    ],
    affectedFiles: [
      'src/domain/analytics/fleetAnalytics.ts',
      'src/presentation/components/web/AnalyticsDashboardSection.tsx',
      'src/presentation/components/web/analyticsPrintTemplate.ts',
      'src/presentation/utils/webPrint.ts',
    ],
  },
  {
    version: 'v1.0.2',
    date: '2026-11-18',
    scope: 'Flota Vehicular · Garage Corporativo & Billetera Legal',
    summary:
      'Módulo de motos y carros corporativos con asignación de pilotos, combustible, desgaste en km y Billetera de documentos legales.',
    changes: [
      'Agregadas tablas vehicles, vehicle_services, vehicle_odometer_logs y vehicle_documents.',
      'Agregados VehiclesSection.tsx, VehicleReportModal.tsx y componentes móviles en components/vehicle/.',
    ],
    affectedFiles: [
      'src/presentation/components/web/VehiclesSection.tsx',
      'scripts/setupVehiclesTables.js',
      'src/constants/vehicleTelemetry.ts',
    ],
  },
];
