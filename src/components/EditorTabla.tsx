import { useState } from 'react';
import { ACCIONES, buscarTabla, columna, nuevoId, TIPO, TIPOS, type Accion, type Columna, type Esquema, type Tabla } from '../core/modelo';

interface Props {
  esquema: Esquema;
  tabla: Tabla;
  /** clave: agrupa cambios seguidos (escribir un nombre) en un solo paso de deshacer */
  cambiar: (f: (e: Esquema) => Esquema, clave?: string) => void;
  elegir: (id: string) => void;
}

const conTabla = (e: Esquema, id: string, f: (t: Tabla) => Tabla): Esquema => ({ ...e, tablas: e.tablas.map((t) => (t.id === id ? f(t) : t)) });
const entero = (s: string) => {
  const n = Number(s);
  return s.trim() === '' || !Number.isFinite(n) ? undefined : Math.trunc(n);
};

export function EditorTabla({ esquema, tabla, cambiar, elegir }: Props) {
  const [nuevaCol, setNuevaCol] = useState('');
  const [destino, setDestino] = useState('');
  const [indiceCols, setIndiceCols] = useState<string[]>([]);

  const setCol = (cid: string, p: Partial<Columna>, clave?: string) =>
    cambiar((e) => conTabla(e, tabla.id, (t) => ({ ...t, columnas: t.columnas.map((c) => (c.id === cid ? ajustar({ ...c, ...p }) : c)) })), clave);

  const quitarCol = (cid: string) =>
    cambiar((e) => ({
      ...conTabla(e, tabla.id, (t) => ({ ...t, columnas: t.columnas.filter((c) => c.id !== cid) })),
      relaciones: e.relaciones.filter((r) => !r.columnas.includes(cid) && !r.referidas.includes(cid)),
      indices: e.indices.map((i) => ({ ...i, columnas: i.columnas.filter((c) => c !== cid) })).filter((i) => i.columnas.length),
    }));

  const moverCol = (i: number, d: -1 | 1) =>
    cambiar((e) =>
      conTabla(e, tabla.id, (t) => {
        const cs = t.columnas.slice();
        const j = i + d;
        if (j < 0 || j >= cs.length) return t;
        [cs[i], cs[j]] = [cs[j], cs[i]];
        return { ...t, columnas: cs };
      }),
    );

  const agregarCol = () => cambiar((e) => conTabla(e, tabla.id, (t) => ({ ...t, columnas: [...t.columnas, columna(`columna_${t.columnas.length + 1}`, 'varchar', { largo: 120 })] })));

  const salen = esquema.relaciones.filter((r) => r.desde === tabla.id);
  const llegan = esquema.relaciones.filter((r) => r.hacia === tabla.id && r.desde !== tabla.id);
  const objetivo = buscarTabla(esquema, destino);
  const pkObjetivo = objetivo?.columnas.filter((c) => c.pk) ?? [];

  const agregarRelacion = () => {
    if (!objetivo || pkObjetivo.length !== 1) return;
    const ref = pkObjetivo[0];
    cambiar((e) => {
      let cid = nuevaCol;
      let ne = e;
      if (!cid) {
        const base = `${objetivo.nombre.replace(/s$/i, '') || 'ref'}_id`;
        let nombre = base;
        for (let k = 2; tabla.columnas.some((c) => c.nombre === nombre); k++) nombre = `${base}${k}`;
        const c = columna(nombre, ref.tipo, { largo: ref.largo, precision: ref.precision, escala: ref.escala });
        cid = c.id;
        ne = conTabla(e, tabla.id, (t) => ({ ...t, columnas: [...t.columnas, c] }));
      }
      return { ...ne, relaciones: [...ne.relaciones, { id: nuevoId('r'), desde: tabla.id, columnas: [cid], hacia: objetivo.id, referidas: [ref.id], alBorrar: 'NO ACTION', alActualizar: 'NO ACTION' }] };
    });
    setDestino('');
    setNuevaCol('');
  };

  const setAccion = (rid: string, k: 'alBorrar' | 'alActualizar', v: Accion) => cambiar((e) => ({ ...e, relaciones: e.relaciones.map((r) => (r.id === rid ? { ...r, [k]: v } : r)) }));

  const nombreCol = (t: Tabla | undefined, ids: string[]) => ids.map((id) => t?.columnas.find((c) => c.id === id)?.nombre ?? '?').join(', ');
  const indices = esquema.indices.filter((i) => i.tabla === tabla.id);

  return (
    <div className="editor">
      <label className="campo">
        <span className="campo__titulo">Nombre de la tabla</span>
        <input className="entrada mono" value={tabla.nombre} maxLength={64} spellCheck={false} onChange={(e) => cambiar((x) => conTabla(x, tabla.id, (t) => ({ ...t, nombre: e.target.value })), `nombre:${tabla.id}`)} />
      </label>

      <section className="editor__seccion" aria-labelledby="cols-titulo">
        <h3 id="cols-titulo">Columnas</h3>
        <ol className="columnas">
          {tabla.columnas.map((c, i) => {
            const info = TIPO.get(c.tipo)!;
            return (
              <li key={c.id} className="columna">
                <div className="columna__fila">
                  <input className="entrada mono" aria-label="Nombre de la columna" value={c.nombre} maxLength={64} spellCheck={false} onChange={(e) => setCol(c.id, { nombre: e.target.value }, `col:${c.id}`)} />
                  <select className="entrada" aria-label={`Tipo de ${c.nombre}`} value={c.tipo} onChange={(e) => setCol(c.id, { tipo: e.target.value as Columna['tipo'] })}>
                    {TIPOS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="columna__fila columna__fila--opciones">
                  {info.args === 'largo' && (
                    <input className="entrada mono columna__num" aria-label={`Largo de ${c.nombre}`} inputMode="numeric" value={c.largo ?? ''} placeholder="largo" onChange={(e) => setCol(c.id, { largo: entero(e.target.value) }, `largo:${c.id}`)} />
                  )}
                  {info.args === 'precision' && (
                    <>
                      <input className="entrada mono columna__num" aria-label={`Precisión de ${c.nombre}`} inputMode="numeric" value={c.precision ?? ''} placeholder="prec." onChange={(e) => setCol(c.id, { precision: entero(e.target.value) }, `p:${c.id}`)} />
                      <input className="entrada mono columna__num" aria-label={`Escala de ${c.nombre}`} inputMode="numeric" value={c.escala ?? ''} placeholder="esc." onChange={(e) => setCol(c.id, { escala: entero(e.target.value) }, `s:${c.id}`)} />
                    </>
                  )}
                  <Interruptor nombre="Llave" titulo="Llave primaria" activo={c.pk} cambiar={(v) => setCol(c.id, { pk: v })} />
                  <Interruptor nombre="Nulo" titulo="Acepta nulos" activo={c.nulo && !c.pk} deshabilitado={c.pk} cambiar={(v) => setCol(c.id, { nulo: v })} />
                  <Interruptor nombre="Única" titulo="Valor único" activo={c.unico} cambiar={(v) => setCol(c.id, { unico: v })} />
                  {info.entero && <Interruptor nombre="Auto" titulo="Autoincremental" activo={c.autoinc} cambiar={(v) => setCol(c.id, { autoinc: v })} />}
                  <input className="entrada mono columna__defecto" aria-label={`Valor por omisión de ${c.nombre}`} placeholder="por omisión" maxLength={200} value={c.defecto ?? ''} spellCheck={false} onChange={(e) => setCol(c.id, { defecto: e.target.value || undefined }, `def:${c.id}`)} />
                  <span className="columna__acciones">
                    <button type="button" className="icono" onClick={() => moverCol(i, -1)} disabled={i === 0} aria-label={`Subir ${c.nombre}`}>
                      ↑
                    </button>
                    <button type="button" className="icono" onClick={() => moverCol(i, 1)} disabled={i === tabla.columnas.length - 1} aria-label={`Bajar ${c.nombre}`}>
                      ↓
                    </button>
                    <button type="button" className="icono icono--quitar" onClick={() => quitarCol(c.id)} aria-label={`Quitar ${c.nombre}`}>
                      ✕
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className="boton boton--chico" onClick={agregarCol} disabled={tabla.columnas.length >= 300}>
          Agregar columna
        </button>
      </section>

      <section className="editor__seccion" aria-labelledby="rel-titulo">
        <h3 id="rel-titulo">Relaciones</h3>
        {salen.length === 0 && llegan.length === 0 && <p className="editor__nota">Esta tabla no apunta a otra ni otras apuntan a ella.</p>}
        <ul className="relaciones">
          {salen.map((r) => {
            const a = buscarTabla(esquema, r.hacia);
            return (
              <li key={r.id} className="relacion">
                <p className="mono">
                  {nombreCol(tabla, r.columnas)} → {a?.nombre}.{nombreCol(a, r.referidas)}
                </p>
                <div className="relacion__acciones">
                  <label>
                    <span>Al borrar</span>
                    <select className="entrada" value={r.alBorrar} onChange={(e) => setAccion(r.id, 'alBorrar', e.target.value as Accion)}>
                      {ACCIONES.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Al cambiar</span>
                    <select className="entrada" value={r.alActualizar} onChange={(e) => setAccion(r.id, 'alActualizar', e.target.value as Accion)}>
                      {ACCIONES.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="icono icono--quitar" onClick={() => cambiar((e) => ({ ...e, relaciones: e.relaciones.filter((x) => x.id !== r.id) }))} aria-label={`Quitar la relación hacia ${a?.nombre}`}>
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
          {llegan.map((r) => {
            const de = buscarTabla(esquema, r.desde);
            return (
              <li key={r.id} className="relacion relacion--llega">
                <button type="button" className="enlace mono" onClick={() => elegir(r.desde)}>
                  {de?.nombre}.{nombreCol(de, r.columnas)}
                </button>{' '}
                apunta a {nombreCol(tabla, r.referidas)}
              </li>
            );
          })}
        </ul>
        <div className="nueva-relacion">
          <label className="campo">
            <span className="campo__titulo">Apuntar a</span>
            <select className="entrada" value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="">Elige una tabla</option>
              {esquema.tablas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre || 'sin nombre'}
                  {t.id === tabla.id ? ' (ella misma)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span className="campo__titulo">Con la columna</span>
            <select className="entrada" value={nuevaCol} onChange={(e) => setNuevaCol(e.target.value)} disabled={!objetivo}>
              <option value="">Nueva: {objetivo ? `${objetivo.nombre.replace(/s$/i, '')}_id` : '…'}</option>
              {tabla.columnas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="boton boton--chico" onClick={agregarRelacion} disabled={!objetivo || pkObjetivo.length !== 1}>
            Agregar
          </button>
        </div>
        {objetivo && pkObjetivo.length !== 1 && (
          <p className="editor__nota">{pkObjetivo.length ? `${objetivo.nombre} tiene una llave primaria de ${pkObjetivo.length} columnas; aquí solo se crean relaciones de una columna.` : `${objetivo.nombre} no tiene llave primaria.`}</p>
        )}
      </section>

      <section className="editor__seccion" aria-labelledby="idx-titulo">
        <h3 id="idx-titulo">Índices</h3>
        <ul className="relaciones">
          {indices.map((i) => (
            <li key={i.id} className="relacion">
              <div className="indice">
                <input className="entrada mono" aria-label="Nombre del índice" value={i.nombre} maxLength={64} spellCheck={false} onChange={(e) => cambiar((x) => ({ ...x, indices: x.indices.map((y) => (y.id === i.id ? { ...y, nombre: e.target.value } : y)) }), `idx:${i.id}`)} />
                <Interruptor nombre="Único" titulo="Índice único" activo={i.unico} cambiar={(v) => cambiar((x) => ({ ...x, indices: x.indices.map((y) => (y.id === i.id ? { ...y, unico: v } : y)) }))} />
                <button type="button" className="icono icono--quitar" onClick={() => cambiar((x) => ({ ...x, indices: x.indices.filter((y) => y.id !== i.id) }))} aria-label={`Quitar el índice ${i.nombre}`}>
                  ✕
                </button>
              </div>
              <p className="editor__nota mono">({nombreCol(tabla, i.columnas)})</p>
            </li>
          ))}
        </ul>
        <fieldset className="nuevo-indice">
          <legend className="campo__titulo">Nuevo índice con</legend>
          <div className="nuevo-indice__cols">
            {tabla.columnas.map((c) => (
              <label key={c.id} className="casilla">
                <input type="checkbox" checked={indiceCols.includes(c.id)} onChange={(e) => setIndiceCols((xs) => (e.target.checked ? [...xs, c.id] : xs.filter((x) => x !== c.id)))} />
                <span className="mono">{c.nombre}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            className="boton boton--chico"
            disabled={!indiceCols.length}
            onClick={() => {
              const cols = tabla.columnas.filter((c) => indiceCols.includes(c.id));
              cambiar((x) => ({ ...x, indices: [...x.indices, { id: nuevoId('i'), tabla: tabla.id, nombre: `idx_${tabla.nombre}_${cols.map((c) => c.nombre).join('_')}`.slice(0, 63), columnas: cols.map((c) => c.id), unico: false }] }));
              setIndiceCols([]);
            }}
          >
            Agregar índice
          </button>
        </fieldset>
      </section>

      <button
        type="button"
        className="boton boton--chico boton--peligro"
        onClick={() =>
          cambiar((e) => ({
            tablas: e.tablas.filter((t) => t.id !== tabla.id),
            relaciones: e.relaciones.filter((r) => r.desde !== tabla.id && r.hacia !== tabla.id),
            indices: e.indices.filter((i) => i.tabla !== tabla.id),
          }))
        }
      >
        Quitar la tabla {tabla.nombre}
      </button>
    </div>
  );
}

/** Coherencia al cambiar una columna: la llave no es nula, solo los enteros se autoincrementan. */
function ajustar(c: Columna): Columna {
  const r = { ...c };
  if (r.pk) r.nulo = false;
  if (!TIPO.get(r.tipo)!.entero) r.autoinc = false;
  if (TIPO.get(r.tipo)!.args !== 'largo') delete r.largo;
  if (TIPO.get(r.tipo)!.args !== 'precision') {
    delete r.precision;
    delete r.escala;
  }
  return r;
}

function Interruptor({ nombre, titulo, activo, cambiar, deshabilitado }: { nombre: string; titulo: string; activo: boolean; cambiar: (v: boolean) => void; deshabilitado?: boolean }) {
  return (
    <button type="button" className="interruptor" aria-pressed={activo} title={titulo} disabled={deshabilitado} onClick={() => cambiar(!activo)}>
      {nombre}
    </button>
  );
}
