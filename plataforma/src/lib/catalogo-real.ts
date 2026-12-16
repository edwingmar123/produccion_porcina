import type { Unidad } from "@/lib/pedidos";

/** Productos reales (Excel sistematizacion) + precios mock iniciales. */
export type ProductoReal = {
  codigo_plu: string;
  nombre: string;
  unidad: Unidad;
  precio: number;
};

export type ServicioReal = {
  codigo: string;
  nombre: string;
  precio_por_kg: number;
};

/** 1649 duplicado en Excel → 1649B para Recorte chorizo. */
export const PRODUCTOS_REALES: ProductoReal[] = [
  { codigo_plu: "1613", nombre: "Brazo x kilo", unidad: "KG", precio: 22000 },
  { codigo_plu: "1626", nombre: "Cabeza de cerdo x kilo", unidad: "KG", precio: 8000 },
  { codigo_plu: "1627", nombre: "Cabeza de lomo x kilo", unidad: "KG", precio: 18000 },
  { codigo_plu: "1202", nombre: "Carne industrial x kilo", unidad: "KG", precio: 14000 },
  { codigo_plu: "1614", nombre: "Costilla con piel x kilo", unidad: "KG", precio: 19000 },
  { codigo_plu: "1638", nombre: "Costilla sin piel x kilo", unidad: "KG", precio: 20000 },
  { codigo_plu: "1734", nombre: "Costilla corriente sin piel x kilo en tiras", unidad: "KG", precio: 19500 },
  { codigo_plu: "1737", nombre: "Costilla corriente en tiras", unidad: "KG", precio: 19000 },
  { codigo_plu: "1736", nombre: "Recortes de costilla KILO", unidad: "KG", precio: 12000 },
  { codigo_plu: "1200", nombre: "Cuadrante x kilo", unidad: "KG", precio: 16000 },
  { codigo_plu: "1624", nombre: "Empella x kilo", unidad: "KG", precio: 11000 },
  { codigo_plu: "1616", nombre: "Espinazo x kilo", unidad: "KG", precio: 10000 },
  { codigo_plu: "1622", nombre: "Hueso blanco x kilo", unidad: "KG", precio: 5000 },
  { codigo_plu: "1611", nombre: "Lomo x kilo", unidad: "KG", precio: 26000 },
  { codigo_plu: "1209", nombre: "Ossobuco x kilo", unidad: "KG", precio: 17000 },
  { codigo_plu: "1732", nombre: "Recorte de papada", unidad: "KG", precio: 9000 },
  { codigo_plu: "1617", nombre: "Papada", unidad: "KG", precio: 13000 },
  { codigo_plu: "1620", nombre: "Pezuña cerdo x unidad", unidad: "UND", precio: 2500 },
  { codigo_plu: "1612", nombre: "Pierna – Pernil x kilo", unidad: "KG", precio: 21000 },
  { codigo_plu: "1628", nombre: "Rebanado x kilo", unidad: "KG", precio: 23000 },
  { codigo_plu: "1735", nombre: "Tocineta plancha", unidad: "KG", precio: 24000 },
  { codigo_plu: "1615", nombre: "Tocineta – Barriguero x kilo", unidad: "KG", precio: 22000 },
  { codigo_plu: "1619", nombre: "Tocino Corriente x kilo", unidad: "KG", precio: 15000 },
  { codigo_plu: "17380", nombre: "Trocitos de cerdo KILO", unidad: "KG", precio: 16000 },
  { codigo_plu: "1618", nombre: "Tocino Especial x kilo", unidad: "KG", precio: 18000 },
  { codigo_plu: "1731", nombre: "Recorte de garra", unidad: "KG", precio: 7000 },
  { codigo_plu: "1719", nombre: "Garra", unidad: "KG", precio: 8000 },
  { codigo_plu: "1720", nombre: "Trompa x kilo", unidad: "KG", precio: 9000 },
  { codigo_plu: "1721", nombre: "Lengua", unidad: "KG", precio: 14000 },
  { codigo_plu: "1665", nombre: "Carne molida corriente x kilo", unidad: "KG", precio: 18000 },
  { codigo_plu: "1671", nombre: "Carne molida especial x kilo", unidad: "KG", precio: 22000 },
  { codigo_plu: "1649", nombre: "Chorizo seleccionado x 1 kg x 10 unds", unidad: "KG", precio: 20000 },
  { codigo_plu: "1678", nombre: "Chorizo seleccionado x unidad", unidad: "UND", precio: 2200 },
  { codigo_plu: "1649B", nombre: "Recorte chorizo x kilo", unidad: "KG", precio: 12000 },
  { codigo_plu: "1717", nombre: "Chuleton de brazo x kilo", unidad: "KG", precio: 21000 },
  { codigo_plu: "1207", nombre: "Chuleton de ossobuco x kilo", unidad: "KG", precio: 19000 },
  { codigo_plu: "1206", nombre: "Chuleton de pierna x kilo", unidad: "KG", precio: 20000 },
  { codigo_plu: "1043", nombre: "Cojin para lechona x kilo", unidad: "KG", precio: 15000 },
  { codigo_plu: "1662", nombre: "Costilla especial x kilo", unidad: "KG", precio: 23000 },
  { codigo_plu: "1042", nombre: "Forro de tocino completo con cabeza para lechona", unidad: "KG", precio: 17000 },
  { codigo_plu: "1676", nombre: "Matambre de cerdo x kilo", unidad: "KG", precio: 25000 },
  { codigo_plu: "1621", nombre: "Orejas x kilo", unidad: "KG", precio: 8000 },
  { codigo_plu: "1041", nombre: "Punta de anca x kilo", unidad: "KG", precio: 24000 },
  { codigo_plu: "1205", nombre: "Solomo de cerdo x kilo", unidad: "KG", precio: 28000 },
  { codigo_plu: "1211", nombre: "Tabla de cerdo x kilo", unidad: "KG", precio: 16000 },
  { codigo_plu: "1212", nombre: "Muchacho de cerdo x kilo", unidad: "KG", precio: 20000 },
  { codigo_plu: "1213", nombre: "Posta de cerdo x kilo", unidad: "KG", precio: 21000 },
  { codigo_plu: "1214", nombre: "Bola-huevo aldana de cerdo x kilo", unidad: "KG", precio: 22000 },
  { codigo_plu: "1215", nombre: "Cadera-ampolleta de cerdo x kilo", unidad: "KG", precio: 21000 },
  { codigo_plu: "8", nombre: "Asadura", unidad: "KG", precio: 6000 },
  { codigo_plu: "7", nombre: "Menudo", unidad: "KG", precio: 5500 },
];

export const SERVICIOS_REALES: ServicioReal[] = [
  { codigo: "911", nombre: "PICADO", precio_por_kg: 500 },
  { codigo: "912", nombre: "MOLIDO", precio_por_kg: 600 },
  { codigo: "913", nombre: "REMOLIDO", precio_por_kg: 700 },
  { codigo: "914", nombre: "ABIERTO", precio_por_kg: 400 },
  { codigo: "915", nombre: "TIRAS", precio_por_kg: 500 },
  { codigo: "916", nombre: "PORCIONADO", precio_por_kg: 800 },
  { codigo: "918", nombre: "SEPARACION GRASA TOCINO", precio_por_kg: 900 },
];
