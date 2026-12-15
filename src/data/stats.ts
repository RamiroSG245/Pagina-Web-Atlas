/**
 * Company-wide headline figures. Single source of truth: every section that
 * shows these numbers must read them from here, never hardcode them.
 */
export const companyStats = {
  clients: 20,
  projects: 69,
  services: 15,
  experienceYears: 20,
  trajectoryYears: 8,
  provinces: 5,
} as const

export interface Stat {
  value: number
  label: string
}

export const stats: Stat[] = [
  { value: companyStats.clients, label: 'Clientes' },
  { value: companyStats.projects, label: 'Proyectos' },
  { value: companyStats.services, label: 'Servicios' },
  { value: companyStats.experienceYears, label: 'Años de experiencia' },
  { value: companyStats.trajectoryYears, label: 'Años de Trayectoria' },
]
