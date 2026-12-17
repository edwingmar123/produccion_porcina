/** Formatos CP-FR-009 / 010 / 012 según ruta o recogida en planta. */

export type DespachoFormato = "valle_risaralda" | "cartago" | "recogida";

export const DESPACHO_FORMATO_LABEL: Record<DespachoFormato, string> = {
  valle_risaralda: "Salida Valle 1 / Valle 2 / Risaralda (CP-FR-009)",
  cartago: "Salida Cartago (CP-FR-010)",
  recogida: "Recogida en empresa · Guía transporte (CP-FR-012)",
};

export type CumpleTri = "C" | "NC" | "NA";
export type SiNo = "SI" | "NO";

/** CP-FR-009 / 010 — registro de salida de mercancía */
export type DespachoSalida = {
  fecha_despacho: string;
  hora_cargue: string;
  placa_vehiculo: string;
  temp_vehiculo: string;
  temp_producto_refrigerado: string;
  temp_producto_congelado: string;
  nombre_conductor: string;
  vehiculo: {
    paredes: CumpleTri;
    piso: CumpleTri;
    techo: CumpleTri;
    cortinas: CumpleTri;
    estibas: CumpleTri;
    unidad_frigorifica: CumpleTri;
    division: CumpleTri;
    dotacion: CumpleTri;
    documentacion: CumpleTri;
  };
  documentos: {
    facturas: SiNo;
    guia_transporte: SiNo;
    trazabilidad: SiNo;
    otro: SiNo;
    otro_detalle: string;
  };
};

/** CP-FR-012 — guía de transporte / recogida */
export type DespachoRecogida = {
  fecha_despacho: string;
  numero_guia: string;
  vehiculo_carga: {
    plagas: "C" | "NC";
    limpieza: "C" | "NC";
    desinfeccion: "C" | "NC";
    documentacion: "C" | "NC";
    temperatura_c: string;
  };
  num_canastillas: string;
  kg_despachados: string;
  temp_producto: string;
  ruta_destino: string;
  tipo_vehiculo: "isotermo" | "frigorifico" | "";
  refrigerante: string;
  placa: string;
  conductor_nombre: string;
  conductor_cedula: string;
  tipo_conservacion: "refrigeracion" | "congelacion" | "";
  lider_nombre: string;
  lider_cedula: string;
  lider_cargo: string;
  conductor_temp_min: string;
  conductor_temp_max: string;
};

export function emptySalida(fecha = todayBogota()): DespachoSalida {
  return {
    fecha_despacho: fecha,
    hora_cargue: "",
    placa_vehiculo: "",
    temp_vehiculo: "",
    temp_producto_refrigerado: "",
    temp_producto_congelado: "",
    nombre_conductor: "",
    vehiculo: {
      paredes: "C",
      piso: "C",
      techo: "C",
      cortinas: "C",
      estibas: "C",
      unidad_frigorifica: "C",
      division: "NA",
      dotacion: "C",
      documentacion: "C",
    },
    documentos: {
      facturas: "SI",
      guia_transporte: "SI",
      trazabilidad: "SI",
      otro: "NO",
      otro_detalle: "",
    },
  };
}

export function emptyRecogida(fecha = todayBogota()): DespachoRecogida {
  return {
    fecha_despacho: fecha,
    numero_guia: "",
    vehiculo_carga: {
      plagas: "C",
      limpieza: "C",
      desinfeccion: "C",
      documentacion: "C",
      temperatura_c: "",
    },
    num_canastillas: "",
    kg_despachados: "",
    temp_producto: "",
    ruta_destino: "",
    tipo_vehiculo: "",
    refrigerante: "",
    placa: "",
    conductor_nombre: "",
    conductor_cedula: "",
    tipo_conservacion: "refrigeracion",
    lider_nombre: "",
    lider_cedula: "",
    lider_cargo: "Líder de despacho",
    conductor_temp_min: "",
    conductor_temp_max: "",
  };
}

function todayBogota() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

/** Sugiere formato según nombre de ruta. */
export function sugerirFormatoDespacho(rutaNombre: string | null | undefined): DespachoFormato {
  const n = (rutaNombre ?? "").toLowerCase();
  if (!n.trim()) return "recogida";
  if (n.includes("cartago")) return "cartago";
  if (n.includes("valle") || n.includes("risaralda")) return "valle_risaralda";
  if (n.includes("recog") || n.includes("planta") || n.includes("empresa")) return "recogida";
  return "valle_risaralda";
}

export function validarDespacho(formato: DespachoFormato, data: DespachoSalida | DespachoRecogida): string | null {
  if (formato === "recogida") {
    const d = data as DespachoRecogida;
    if (!d.fecha_despacho) return "Indica la fecha de despacho";
    if (!d.placa.trim()) return "Indica la placa del vehículo";
    if (!d.conductor_nombre.trim()) return "Indica el nombre del conductor";
    if (!d.vehiculo_carga.temperatura_c.trim()) return "Indica la temperatura del vehículo";
    if (!d.temp_producto.trim()) return "Indica la temperatura del producto";
    return null;
  }
  const d = data as DespachoSalida;
  if (!d.fecha_despacho) return "Indica la fecha de despacho";
  if (!d.placa_vehiculo.trim()) return "Indica la placa del vehículo";
  if (!d.nombre_conductor.trim()) return "Indica el nombre del conductor / responsable";
  if (!d.temp_vehiculo.trim()) return "Indica la temperatura del vehículo";
  if (!d.temp_producto_refrigerado.trim() && !d.temp_producto_congelado.trim()) {
    return "Indica al menos una temperatura de producto (refrigerado o congelado)";
  }
  return null;
}
