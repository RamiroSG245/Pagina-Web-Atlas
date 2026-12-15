import { services, type Service } from '../../data/services'

export interface ProcessStage {
  /** Lifecycle stage shown as the node label on the process line. */
  stage: string
  service: Service
}

/**
 * Project lifecycle spine. Each stage points at a service by its exact title in
 * `src/data/services.ts`, so the copy stays owned by the data file.
 */
const STAGE_MAP: { stage: string; serviceTitle: string }[] = [
  { stage: 'Ingeniería', serviceTitle: 'Ingeniería de Detalle' },
  { stage: 'Fabricación', serviceTitle: 'Fabricación de tableros' },
  { stage: 'Programación', serviceTitle: 'Programación de PLC, HMI y SCADA' },
  { stage: 'Puesta en marcha', serviceTitle: 'Servicios de Campo' },
]

export const processStages: ProcessStage[] = STAGE_MAP.flatMap(({ stage, serviceTitle }) => {
  const service = services.find((s) => s.title === serviceTitle)
  return service ? [{ stage, service }] : []
})

const stageTitles = new Set(processStages.map((s) => s.service.title))

/** Services that run alongside the lifecycle instead of being one of its stages. */
export const complementaryServices: Service[] = services.filter((s) => !stageTitles.has(s.title))
