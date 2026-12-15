export interface Client {
  name: string
  logo: string
  /** Intrinsic pixel size of the logo file, used for optical sizing. */
  width: number
  height: number
}

export const clients: Client[] = [
  { name: 'SISCON', logo: '/images/clients/logos/siscon.webp', width: 594, height: 200 },
  { name: 'ChampionX', logo: '/images/clients/logos/championx.webp', width: 640, height: 107 },
  { name: 'Halliburton', logo: '/images/clients/logos/halliburton.webp', width: 640, height: 82 },
  { name: 'YPF', logo: '/images/clients/logos/ypf.webp', width: 477, height: 200 },
  { name: 'PECOM', logo: '/images/clients/logos/pecom.webp', width: 616, height: 200 },
  { name: 'AESA', logo: '/images/clients/logos/aesa.webp', width: 334, height: 200 },
  { name: 'CGC', logo: '/images/clients/logos/cgc.webp', width: 197, height: 81 },
  { name: 'CAPSA-Capex', logo: '/images/clients/logos/capex.webp', width: 248, height: 200 },
  { name: 'Tecpetrol', logo: '/images/clients/logos/tecpetrol.webp', width: 267, height: 200 },
  { name: 'Geo Patagonia', logo: '/images/clients/logos/geopatagonia.webp', width: 478, height: 159 },
  { name: 'CALFRAC', logo: '/images/clients/logos/calfrac.webp', width: 168, height: 200 },
  { name: 'MARBAR', logo: '/images/clients/logos/marbar.webp', width: 640, height: 171 },
  { name: 'DIPAR', logo: '/images/clients/logos/dipar.webp', width: 386, height: 200 },
  { name: 'Racklatina', logo: '/images/clients/logos/racklatina.webp', width: 250, height: 27 },
  { name: 'Rockwell Automation', logo: '/images/clients/logos/rockwell.webp', width: 640, height: 193 },
  { name: 'Weatherford', logo: '/images/clients/logos/weatherford.webp', width: 451, height: 200 },
  { name: 'NOV Tuboscope', logo: '/images/clients/logos/tuboscope.webp', width: 326, height: 200 },
  { name: 'Tomrel', logo: '/images/clients/logos/tomrel.webp', width: 568, height: 200 },
  { name: 'Polyar', logo: '/images/clients/logos/polyar.webp', width: 640, height: 195 },
  { name: 'Norpatagonica', logo: '/images/clients/logos/norpatagonica.webp', width: 220, height: 200 },
  { name: 'VERMAZ', logo: '/images/clients/logos/vermaz.webp', width: 293, height: 200 },
  { name: 'Minera Santa Cruz', logo: '/images/clients/logos/minera.webp', width: 584, height: 200 },
  { name: 'Palmero', logo: '/images/clients/logos/palmero.webp', width: 640, height: 135 },
  { name: 'HF Comunicaciones', logo: '/images/clients/logos/hf-comunicaciones.webp', width: 640, height: 119 },
  { name: 'MAG Well Services', logo: '/images/clients/logos/mag.webp', width: 389, height: 200 },
  { name: 'Perforaciones Iglesianas', logo: '/images/clients/logos/perforaciones-iglesianas.webp', width: 366, height: 200 },
]
