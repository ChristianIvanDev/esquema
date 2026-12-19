import { buscarColumna, buscarTabla, TIPO, type Dialecto, type Esquema } from './modelo';
import { esRowid, LARGO_MAXIMO, necesitaComillas, RESERVADAS } from './sql';

export interface Problema {
  nivel: 'error' | 'aviso';
  texto: string;
  tabla?: string;
}

const NOMBRE_MOTOR: Record<Dialecto, string> = { postgres: 'PostgreSQL', mysql: 'MySQL', sqlite: 'SQLite' };

/** Lo que haría fallar el SQL (error) o lo que conviene revisar (aviso), para el motor elegido. */
export function revisar(e: Esquema, d: Dialecto): Problema[] {
  const out: Problema[] = [];
  const motor = NOMBRE_MOTOR[d];
  const max = LARGO_MAXIMO[d];
  const nombres = new Map<string, number>();
  for (const t of e.tablas) nombres.set(t.nombre.trim().toLowerCase(), (nombres.get(t.nombre.trim().toLowerCase()) ?? 0) + 1);

  for (const t of e.tablas) {
    const err = (texto: string) => out.push({ nivel: 'error', texto, tabla: t.id });
    const av = (texto: string) => out.push({ nivel: 'aviso', texto, tabla: t.id });
    const n = t.nombre.trim() || 'Tabla sin nombre';
    if (!t.nombre.trim()) err('Una tabla no tiene nombre.');
    else if ((nombres.get(t.nombre.trim().toLowerCase()) ?? 0) > 1) err(`Hay más de una tabla llamada ${n}.`);
    if (t.nombre.length > max) av(`${n}: el nombre pasa de ${max} caracteres, el máximo de ${motor}.`);
    if (t.nombre.trim() && RESERVADAS.has(t.nombre.toUpperCase())) av(`${n} es palabra reservada; se escribe entre comillas y habrá que citarla igual en cada consulta.`);
    if (!t.columnas.length) err(`${n} no tiene columnas.`);
    else if (!t.columnas.some((c) => c.pk)) av(`${n} no tiene llave primaria.`);

    const cols = new Map<string, number>();
    for (const c of t.columnas) cols.set(c.nombre.trim().toLowerCase(), (cols.get(c.nombre.trim().toLowerCase()) ?? 0) + 1);
    const autoincs = t.columnas.filter((c) => c.autoinc);
    if (d === 'mysql' && autoincs.length > 1) err(`${n}: MySQL permite una sola columna AUTO_INCREMENT por tabla.`);

    for (const c of t.columnas) {
      const cn = `${n}.${c.nombre.trim() || '(sin nombre)'}`;
      const info = TIPO.get(c.tipo)!;
      if (!c.nombre.trim()) err(`${n} tiene una columna sin nombre.`);
      else if ((cols.get(c.nombre.trim().toLowerCase()) ?? 0) > 1) err(`${n} tiene más de una columna llamada ${c.nombre.trim()}.`);
      if (c.nombre.length > max) av(`${cn}: el nombre pasa de ${max} caracteres.`);
      if (c.nombre.trim() && RESERVADAS.has(c.nombre.toUpperCase())) av(`${cn} es palabra reservada; se escribe entre comillas.`);
      else if (c.nombre.trim() && d === 'postgres' && necesitaComillas(c.nombre, d) && /[A-Z]/.test(c.nombre)) av(`${cn} tiene mayúsculas; PostgreSQL lo guardará con comillas y habrá que citarlo así siempre.`);
      if (info.args === 'largo' && !(Number.isInteger(c.largo ?? 255) && (c.largo ?? 255) >= 1 && (c.largo ?? 255) <= 65535)) err(`${cn}: el largo debe ser un entero de 1 a 65,535.`);
      if (info.args === 'precision') {
        const p = c.precision ?? 12;
        const s = c.escala ?? 2;
        if (!(Number.isInteger(p) && p >= 1 && p <= (d === 'mysql' ? 65 : 1000))) err(`${cn}: la precisión debe ser un entero de 1 a ${d === 'mysql' ? 65 : 1000}.`);
        else if (!(Number.isInteger(s) && s >= 0 && s <= p)) err(`${cn}: la escala debe estar entre 0 y la precisión (${p}).`);
      }
      if (c.autoinc && !info.entero) err(`${cn}: solo un entero puede ser autoincremental.`);
      if (c.autoinc && info.entero) {
        if (d === 'mysql' && !c.pk && !c.unico) err(`${cn}: en MySQL una columna AUTO_INCREMENT debe ser llave primaria o única.`);
        if (d === 'sqlite' && !esRowid(t, c)) av(`${cn}: SQLite solo acepta AUTOINCREMENT en una llave primaria entera de una columna; aquí se omite.`);
        if (c.defecto?.trim()) av(`${cn}: una columna autoincremental no lleva valor por omisión; se omite.`);
      }
      if (c.defecto && /;|--|\/\*/.test(c.defecto)) err(`${cn}: el valor por omisión no puede llevar punto y coma ni comentarios.`);
      if (d === 'mysql' && c.defecto?.trim() && (c.tipo === 'texto' || c.tipo === 'binario' || c.tipo === 'json') && !/^\(.*\)$/.test(c.defecto.trim()))
        av(`${cn}: MySQL solo acepta valores por omisión en TEXT, BLOB y JSON escritos como expresión entre paréntesis (8.0.13 o posterior).`);
      if (d === 'mysql' && c.unico && (c.tipo === 'texto' || c.tipo === 'binario')) err(`${cn}: MySQL no puede hacer única una columna TEXT o BLOB sin largo; usa texto con límite.`);
      if (d === 'mysql' && c.pk && (c.tipo === 'texto' || c.tipo === 'binario' || c.tipo === 'json')) err(`${cn}: MySQL no acepta TEXT, BLOB o JSON como llave primaria.`);
    }
  }

  for (const r of e.relaciones) {
    const de = buscarTabla(e, r.desde);
    const a = buscarTabla(e, r.hacia);
    if (!de || !a) continue;
    const err = (texto: string) => out.push({ nivel: 'error', texto, tabla: de.id });
    const av = (texto: string) => out.push({ nivel: 'aviso', texto, tabla: de.id });
    const cols = r.columnas.map((id) => buscarColumna(de, id));
    const refs = r.referidas.map((id) => buscarColumna(a, id));
    const quien = `${de.nombre} → ${a.nombre}`;
    if (cols.some((c) => !c) || refs.some((c) => !c) || !cols.length) {
      err(`${quien}: la relación usa una columna que ya no existe.`);
      continue;
    }
    if (cols.length !== refs.length) {
      err(`${quien}: la relación tiene ${cols.length} columnas de un lado y ${refs.length} del otro.`);
      continue;
    }
    const pk = a.columnas.filter((c) => c.pk).map((c) => c.id);
    const igualPk = pk.length === refs.length && refs.every((c) => pk.includes(c!.id));
    const unica = refs.length === 1 && refs[0]!.unico;
    const indiceUnico = e.indices.some((i) => i.tabla === a.id && i.unico && i.columnas.length === refs.length && refs.every((c) => i.columnas.includes(c!.id)));
    if (!igualPk && !unica && !indiceUnico) err(`${quien}: las columnas referidas deben ser la llave primaria de ${a.nombre} o ser únicas.`);
    cols.forEach((c, k) => {
      const ref = refs[k]!;
      const base = (t: string) => (t === 'entero' || t === 'entero_grande' || t === 'entero_chico' ? 'entero' : t === 'char' || t === 'varchar' ? 'texto' : t);
      if (c!.tipo !== ref.tipo) {
        const mismo = base(c!.tipo) === base(ref.tipo);
        (mismo ? av : err)(`${de.nombre}.${c!.nombre} es ${TIPO.get(c!.tipo)!.nombre.toLowerCase()} y ${a.nombre}.${ref.nombre} es ${TIPO.get(ref.tipo)!.nombre.toLowerCase()}${mismo ? '; conviene que sean iguales' : ''}.`);
      }
      if (c!.autoinc) av(`${de.nombre}.${c!.nombre} es autoincremental y a la vez apunta a ${a.nombre}; casi siempre es un error.`);
    });
    if ((r.alBorrar === 'SET NULL' || r.alActualizar === 'SET NULL') && cols.some((c) => !c!.nulo || c!.pk))
      err(`${quien}: «Dejar en nulo» necesita que ${cols.map((c) => c!.nombre).join(', ')} acepte nulos.`);
    if (d === 'mysql' && (r.alBorrar === 'SET DEFAULT' || r.alActualizar === 'SET DEFAULT')) err(`${quien}: InnoDB de MySQL no acepta SET DEFAULT en llaves foráneas.`);
  }

  const nombresIndice = new Set<string>();
  for (const i of e.indices) {
    const t = buscarTabla(e, i.tabla);
    if (!t) continue;
    const k = d === 'mysql' ? `${t.nombre}.${i.nombre}`.toLowerCase() : i.nombre.toLowerCase();
    if (!i.nombre.trim()) out.push({ nivel: 'error', texto: `${t.nombre}: un índice no tiene nombre.`, tabla: t.id });
    else if (nombresIndice.has(k)) out.push({ nivel: 'error', texto: `El índice ${i.nombre} está repetido.`, tabla: t.id });
    nombresIndice.add(k);
    if (!i.columnas.length || i.columnas.some((c) => !buscarColumna(t, c))) out.push({ nivel: 'error', texto: `${t.nombre}: el índice ${i.nombre} usa una columna que ya no existe.`, tabla: t.id });
  }
  return out;
}
