import { ACCIONES, TIPO, type Accion, type Columna, type Esquema, type Indice, type Relacion, type Tabla } from './modelo';
import { MAX_COLUMNAS, MAX_TABLAS } from './lector';

/** Archivo de proyecto: el diagrama en JSON. Al abrirlo, cada campo se valida y se acota. */
export const LIMITE_PROYECTO = 5 * 1024 * 1024;

export const aProyecto = (e: Esquema) => JSON.stringify({ formato: 'esquema', v: 1, ...e }, null, 1);

const txt = (x: unknown, max = 64) => (typeof x === 'string' ? x.slice(0, max) : '');
const id = (x: unknown) => (typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x) ? x : null);
const num = (x: unknown, min: number, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : undefined);
const accion = (x: unknown): Accion => (ACCIONES.some((a) => a.id === x) ? (x as Accion) : 'NO ACTION');
const ids = (x: unknown) => (Array.isArray(x) ? x.slice(0, 32).map(id).filter((y): y is string => !!y) : []);

function limpiarColumna(o: unknown): Columna | null {
  if (!o || typeof o !== 'object') return null;
  const c = o as Record<string, unknown>;
  const cid = id(c.id);
  if (!cid || typeof c.tipo !== 'string' || !TIPO.has(c.tipo as Columna['tipo'])) return null;
  return {
    id: cid,
    nombre: txt(c.nombre),
    tipo: c.tipo as Columna['tipo'],
    largo: num(c.largo, 1, 65535),
    precision: num(c.precision, 1, 1000),
    escala: num(c.escala, 0, 1000),
    nulo: c.nulo !== false,
    pk: c.pk === true,
    unico: c.unico === true,
    autoinc: c.autoinc === true,
    defecto: typeof c.defecto === 'string' && c.defecto ? c.defecto.slice(0, 200) : undefined,
  };
}

export function deProyecto(texto: string): Esquema | null {
  if (texto.length > LIMITE_PROYECTO) return null;
  try {
    const o = JSON.parse(texto);
    if (!o || o.formato !== 'esquema' || o.v !== 1 || !Array.isArray(o.tablas)) return null;
    const tablas: Tabla[] = [];
    for (const t of o.tablas.slice(0, MAX_TABLAS)) {
      const tid = id(t?.id);
      if (!tid || !Array.isArray(t.columnas)) continue;
      tablas.push({
        id: tid,
        nombre: txt(t.nombre),
        x: num(t.x, -1e5, 1e5) ?? 0,
        y: num(t.y, -1e5, 1e5) ?? 0,
        columnas: t.columnas.slice(0, MAX_COLUMNAS).map(limpiarColumna).filter((c: Columna | null): c is Columna => !!c),
      });
    }
    const hay = new Set(tablas.map((t) => t.id));
    const relaciones: Relacion[] = (Array.isArray(o.relaciones) ? o.relaciones.slice(0, 2000) : [])
      .map((r: Record<string, unknown>) => ({
        id: id(r?.id) ?? '',
        nombre: typeof r?.nombre === 'string' && r.nombre ? r.nombre.slice(0, 64) : undefined,
        desde: id(r?.desde) ?? '',
        columnas: ids(r?.columnas),
        hacia: id(r?.hacia) ?? '',
        referidas: ids(r?.referidas),
        alBorrar: accion(r?.alBorrar),
        alActualizar: accion(r?.alActualizar),
      }))
      .filter((r: Relacion) => r.id && hay.has(r.desde) && hay.has(r.hacia) && r.columnas.length);
    const indices: Indice[] = (Array.isArray(o.indices) ? o.indices.slice(0, 2000) : [])
      .map((i: Record<string, unknown>) => ({ id: id(i?.id) ?? '', tabla: id(i?.tabla) ?? '', nombre: txt(i?.nombre), columnas: ids(i?.columnas), unico: i?.unico === true }))
      .filter((i: Indice) => i.id && hay.has(i.tabla) && i.columnas.length);
    return { tablas, relaciones, indices };
  } catch {
    return null;
  }
}
