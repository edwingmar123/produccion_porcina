/** % del canal por PLU (editable en proyección; semilla inicial). */
export const PORCENTAJE_CANAL_DEFAULT: Record<string, number> = {
  "1612": 22, // Pierna
  "1611": 8, // Lomo
  "1613": 10, // Brazo
  "1615": 12, // Tocineta / barriguero
  "1614": 7, // Costilla con piel
  "1616": 6, // Espinazo
  "1626": 5, // Cabeza
  "1624": 4, // Empella
  "1617": 3, // Papada
  "1622": 3, // Hueso blanco
  "1209": 3, // Ossobuco
  "8": 2, // Asadura
  "7": 2, // Menudo
  "1621": 1.5, // Orejas
  "1719": 1.5, // Garra
  "1720": 1, // Trompa
  "1721": 1, // Lengua
  "1619": 4, // Tocino corriente
  "1200": 4, // Cuadrante
};

export function defaultPorcentajeCanal(codigo_plu: string, unidad: "KG" | "UND") {
  if (unidad === "UND") return 0;
  return PORCENTAJE_CANAL_DEFAULT[codigo_plu] ?? 0;
}

export function totalIngresadoKg(canales: number, pesoPromedio: number) {
  const c = Number(canales) || 0;
  const p = Number(pesoPromedio) || 0;
  if (c <= 0 || p <= 0) return 0;
  return c * p;
}

/** kg de corte = total canal × (% / 100). Redondeo a 4 decimales. */
export function kgDesdePorcentaje(totalKg: number, porcentaje: number) {
  const pct = Number(porcentaje) || 0;
  if (!(totalKg > 0) || !(pct > 0)) return 0;
  return Math.round(totalKg * (pct / 100) * 10000) / 10000;
}
