import { historyStats } from './history'

export interface Stat {
  value: number
  label: string
}

export const stats: Stat[] = [
  { value: historyStats.clients, label: 'Clientes' },
  { value: historyStats.projects, label: 'Proyectos' },
  { value: 15, label: 'Servicios' },
  { value: 20, label: 'Años de experiencia' },
  { value: historyStats.years, label: 'Años de Trayectoria' },
]
