/** Projects delivered per province (source: company presence map, 2026). */
export interface ProvincePresence {
  province: string
  projects: number
}

/** Ordered as the map lights up: home base first, then outward. */
export const presence: ProvincePresence[] = [
  { province: 'Chubut', projects: 47 },
  { province: 'Santa Cruz', projects: 17 },
  { province: 'Neuquén', projects: 7 },
  { province: 'Buenos Aires', projects: 1 },
  { province: 'Salta', projects: 1 },
]
