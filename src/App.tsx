import { useEffect, useMemo, useRef, useState } from 'react';
import { ejemplo } from './core/ejemplo';
import { leerSql, MAX_TABLAS } from './core/lector';
import { buscarTabla, columna, nuevoId, vacio, type Dialecto, type Esquema } from './core/modelo';
import { aProyecto, deProyecto, LIMITE_PROYECTO } from './core/proyecto';
import { revisar } from './core/revisar';
import { aSql } from './core/sql';
import { descargar } from './formato';
import { Lienzo, type LienzoApi } from './components/Lienzo';
import { EditorTabla } from './components/EditorTabla';
import { Codigo } from './components/Codigo';
import { Importar } from './components/Importar';
import { Aviso, abrirDescargo } from './components/Aviso';

interface Historia {
  pasado: Esquema[];
  actual: Esquema;
  futuro: Esquema[];
}

const PASOS = 150;

export function App() {
  const [h, setH] = useState<Historia>(() => ({ pasado: [], actual: ejemplo(), futuro: [] }));
  const [esEjemplo, setEsEjemplo] = useState(true);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [pestana, setPestana] = useState<'tabla' | 'sql'>('sql');
  const [dialecto, setDialecto] = useState<Dialecto>('postgres');
  const [importar, setImportar] = useState(false);
  const [reporte, setReporte] = useState<{ texto: string; avisos: string[] } | null>(null);
  const [sinGuardar, setSinGuardar] = useState(false);
  const lienzo = useRef<LienzoApi>(null);
  const abrir = useRef<HTMLInputElement>(null);
  const ultimo = useRef<{ clave?: string; t: number }>({ t: 0 });

  const e = h.actual;

  /** Cada cambio es un paso de deshacer, salvo los seguidos con la misma clave (escribir, arrastrar). */
  const cambiar = (f: (x: Esquema) => Esquema, clave?: string) => {
    const ahora = Date.now();
    const juntar = !!clave && ultimo.current.clave === clave && ahora - ultimo.current.t < 1500;
    ultimo.current = { clave, t: ahora };
    setH((x) => {
      const nuevo = f(x.actual);
      if (nuevo === x.actual) return x;
      return juntar ? { ...x, actual: nuevo, futuro: [] } : { pasado: [...x.pasado.slice(-PASOS), x.actual], actual: nuevo, futuro: [] };
    });
    setEsEjemplo(false);
    setSinGuardar(true);
  };
  const reemplazar = (nuevo: Esquema) => {
    ultimo.current = { t: 0 };
    setH((x) => ({ pasado: [...x.pasado.slice(-PASOS), x.actual], actual: nuevo, futuro: [] }));
    setSeleccion(null);
    setEsEjemplo(false);
  };
  const deshacer = () => {
    ultimo.current = { t: 0 };
    setH((x) => (x.pasado.length ? { pasado: x.pasado.slice(0, -1), actual: x.pasado[x.pasado.length - 1], futuro: [x.actual, ...x.futuro] } : x));
  };
  const rehacer = () => {
    ultimo.current = { t: 0 };
    setH((x) => (x.futuro.length ? { pasado: [...x.pasado, x.actual], actual: x.futuro[0], futuro: x.futuro.slice(1) } : x));
  };

  const sql = useMemo(() => aSql(e, dialecto), [e, dialecto]);
  const problemas = useMemo(() => revisar(e, dialecto), [e, dialecto]);
  const errores = problemas.filter((p) => p.nivel === 'error').length;
  const tabla = seleccion ? buscarTabla(e, seleccion) : undefined;

  const elegir = (id: string | null) => {
    setSeleccion(id);
    if (id) {
      setPestana('tabla');
      lienzo.current?.mostrar(id);
    }
  };

  const nuevaTabla = () => {
    if (e.tablas.length >= MAX_TABLAS) return;
    const { x, y } = lienzo.current?.centro() ?? { x: 40, y: 40 };
    let nombre = 'tabla_nueva';
    for (let k = 2; e.tablas.some((t) => t.nombre === nombre); k++) nombre = `tabla_nueva_${k}`;
    const t = { id: nuevoId('t'), nombre, x, y, columnas: [columna('id', 'entero', { pk: true, nulo: false, autoinc: true })] };
    cambiar((x) => ({ ...x, tablas: [...x.tablas, t] }));
    setSeleccion(t.id);
    setPestana('tabla');
  };

  useEffect(() => {
    const teclas = (ev: KeyboardEvent) => {
      const el = ev.target instanceof HTMLElement ? ev.target : document.body;
      const escribiendo = el.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]');
      const mod = ev.ctrlKey || ev.metaKey;
      if (mod && ev.key.toLowerCase() === 'z' && !escribiendo) {
        ev.preventDefault();
        if (ev.shiftKey) rehacer();
        else deshacer();
      } else if (mod && ev.key.toLowerCase() === 'y' && !escribiendo) {
        ev.preventDefault();
        rehacer();
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && !escribiendo && seleccion && el.closest('.lienzo')) {
        ev.preventDefault();
        const id = seleccion;
        cambiar((x) => ({ tablas: x.tablas.filter((t) => t.id !== id), relaciones: x.relaciones.filter((r) => r.desde !== id && r.hacia !== id), indices: x.indices.filter((i) => i.tabla !== id) }));
        setSeleccion(null);
      } else if (ev.key === 'Escape' && !escribiendo) setSeleccion(null);
    };
    window.addEventListener('keydown', teclas);
    return () => window.removeEventListener('keydown', teclas);
  });

  useEffect(() => {
    if (!sinGuardar) return;
    const salir = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', salir);
    return () => window.removeEventListener('beforeunload', salir);
  }, [sinGuardar]);

  const leer = (texto: string) => {
    const l = leerSql(texto);
    setImportar(false);
    if (!l.esquema.tablas.length) {
      setReporte({ texto: 'No se encontró ningún CREATE TABLE en el texto.', avisos: l.avisos });
      return;
    }
    reemplazar(l.esquema);
    setSinGuardar(true);
    if (l.dialecto) setDialecto(l.dialecto);
    setPestana('sql');
    const ign = [...l.ignoradas].map(([k, n]) => `${k} (${n})`).join(', ');
    const s = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
    setReporte({
      texto: `Se leyeron ${s(l.esquema.tablas.length, 'tabla', 'tablas')}, ${s(l.esquema.relaciones.length, 'relación', 'relaciones')} y ${s(l.esquema.indices.length, 'índice', 'índices')}${l.dialecto ? `; parece ${{ postgres: 'PostgreSQL', mysql: 'MySQL', sqlite: 'SQLite' }[l.dialecto]}` : ''}.${ign ? ` Se ignoraron: ${ign}.` : ''}`,
      avisos: l.avisos,
    });
  };

  const abrirArchivo = async (f: File) => {
    if (f.size > LIMITE_PROYECTO) return setReporte({ texto: 'El archivo pasa de 5 MB.', avisos: [] });
    const p = deProyecto(await f.text());
    if (!p) return setReporte({ texto: 'Ese archivo no es un proyecto de Esquema.', avisos: [] });
    reemplazar(p);
    setSinGuardar(false);
    setReporte({ texto: `Se abrió ${f.name}.`, avisos: [] });
  };

  return (
    <div className="app">
      <header className="cabecera">
        <a className="marca" href="./">
          <span className="marca__icono" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="8" height="7" rx="1.5" />
              <rect x="13" y="13" width="8" height="7" rx="1.5" />
              <path d="M11 7.5h3a2 2 0 0 1 2 2V13" />
            </svg>
          </span>
          Esquema
        </a>
        <div className="cabecera__acciones">
          <button type="button" className="boton boton--quieto boton--chico" onClick={deshacer} disabled={!h.pasado.length} aria-keyshortcuts="Control+Z">
            Deshacer
          </button>
          <button type="button" className="boton boton--quieto boton--chico" onClick={rehacer} disabled={!h.futuro.length} aria-keyshortcuts="Control+Shift+Z">
            Rehacer
          </button>
          <button type="button" className="boton boton--quieto" onClick={() => setImportar(true)}>
            Leer SQL
          </button>
          <button type="button" className="boton boton--quieto" onClick={() => abrir.current?.click()}>
            Abrir
          </button>
          <button
            type="button"
            className="boton"
            onClick={() => {
              descargar('esquema.json', aProyecto(e), 'application/json');
              setSinGuardar(false);
            }}
          >
            Guardar proyecto
          </button>
          <input ref={abrir} type="file" accept=".json,application/json" className="oculto" tabIndex={-1} aria-hidden="true" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) abrirArchivo(f); ev.target.value = ''; }} />
        </div>
      </header>

      <main className="contenido contenido--ancho">
        <div className="intro intro--compacta">
          <h1>Dibuja tus tablas, llévate el SQL.</h1>
          <p>
            Arma tablas, columnas y relaciones sobre un lienzo y Esquema escribe el SQL para PostgreSQL, MySQL o SQLite, con las diferencias de cada motor. También lee el SQL que
            ya tienes, o un respaldo de pg_dump o mysqldump, y lo dibuja. Todo pasa en tu navegador.
          </p>
        </div>

        {esEjemplo && (
          <div className="ejemplo" role="status">
            <p>
              <strong>Estás viendo un ejemplo:</strong> una tienda en línea con categorías, productos, clientes, pedidos y sus partidas.
            </p>
            <button type="button" className="boton boton--principal" onClick={() => { reemplazar(vacio()); setPestana('sql'); }}>
              Empezar en blanco
            </button>
          </div>
        )}

        {reporte && (
          <div className="reporte" role="status">
            <p>{reporte.texto}</p>
            {reporte.avisos.length > 0 && (
              <details>
                <summary>{reporte.avisos.length === 1 ? '1 detalle' : `${reporte.avisos.length} detalles`}</summary>
                <ul>
                  {reporte.avisos.slice(0, 50).map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </details>
            )}
            <button type="button" className="icono" onClick={() => setReporte(null)} aria-label="Cerrar el aviso">
              ✕
            </button>
          </div>
        )}

        <div className="mesa">
          <div className="mesa__lienzo">
            <div className="mesa__barra">
              <button type="button" className="boton boton--chico boton--principal" onClick={nuevaTabla}>
                Nueva tabla
              </button>
              <span className="mesa__cuenta">
                {e.tablas.length} {e.tablas.length === 1 ? 'tabla' : 'tablas'} · {e.relaciones.length} {e.relaciones.length === 1 ? 'relación' : 'relaciones'}
              </span>
              <p className="lienzo__ayuda">Arrastra el fondo para moverte · Ctrl + rueda para acercar · ? acepta nulos</p>
            </div>
            <Lienzo
              ref={lienzo}
              esquema={e}
              seleccion={seleccion}
              elegir={elegir}
              mover={(id, x, y, inicio) => cambiar((s) => ({ ...s, tablas: s.tablas.map((t) => (t.id === id ? { ...t, x, y } : t)) }), inicio ? `mover:${id}:${Date.now()}` : ultimo.current.clave)}
            />
            {!e.tablas.length && (
              <div className="mesa__vacia">
                <p>El lienzo está vacío.</p>
                <button type="button" className="boton boton--principal" onClick={nuevaTabla}>
                  Nueva tabla
                </button>
                <button type="button" className="boton boton--quieto" onClick={() => setImportar(true)}>
                  Leer SQL
                </button>
              </div>
            )}
          </div>

          <aside className="mesa__panel" aria-label="Detalle">
            <div className="pestanas" role="tablist">
              <button type="button" role="tab" id="p-tabla" aria-selected={pestana === 'tabla'} aria-controls="v-tabla" className="pestana" onClick={() => setPestana('tabla')}>
                Tabla{tabla ? `: ${tabla.nombre || 'sin nombre'}` : ''}
              </button>
              <button type="button" role="tab" id="p-sql" aria-selected={pestana === 'sql'} aria-controls="v-sql" className="pestana" onClick={() => setPestana('sql')}>
                SQL
                {errores > 0 && <span className="insignia insignia--mal">{errores}</span>}
              </button>
            </div>
            <div role="tabpanel" id="v-tabla" aria-labelledby="p-tabla" hidden={pestana !== 'tabla'} className="mesa__vista">
              {tabla ? (
                <EditorTabla key={tabla.id} esquema={e} tabla={tabla} cambiar={cambiar} elegir={elegir} />
              ) : (
                <p className="editor__nota">Elige una tabla en el lienzo para editar sus columnas, relaciones e índices.</p>
              )}
            </div>
            <div role="tabpanel" id="v-sql" aria-labelledby="p-sql" hidden={pestana !== 'sql'} className="mesa__vista">
              <Codigo sql={sql} dialecto={dialecto} setDialecto={setDialecto} problemas={problemas} elegir={elegir} />
            </div>
          </aside>
        </div>

        <section className="notas" aria-labelledby="como-titulo">
          <h2 id="como-titulo">Lo que cambia de un motor a otro</h2>
          <ul>
            <li>
              <strong>Autoincremental:</strong> SERIAL o BIGSERIAL en PostgreSQL; AUTO_INCREMENT en MySQL, que la pide en una llave; en SQLite solo existe como INTEGER PRIMARY
              KEY AUTOINCREMENT de una columna.
            </li>
            <li>
              <strong>Nombres:</strong> PostgreSQL pasa a minúsculas lo que no va entre comillas, así que un nombre con mayúsculas se escribe entre comillas dobles. MySQL usa
              comillas invertidas. Las palabras reservadas (user, order, group…) siempre van entre comillas.
            </li>
            <li>
              <strong>Relaciones en ciclo:</strong> si dos tablas se apuntan entre sí, PostgreSQL y MySQL las agregan al final con ALTER TABLE. SQLite no admite ALTER TABLE … ADD
              CONSTRAINT, pero tampoco revisa la tabla referida al crearla, así que ahí van dentro del CREATE TABLE.
            </li>
            <li>
              <strong>Tipos:</strong> SQLite no tiene fecha, UUID ni JSON propios: se guardan como texto. MySQL no tiene UUID y usa CHAR(36). Sí o no es BOOLEAN en los tres; en
              SQLite su valor por omisión se escribe como 1 o 0.
            </li>
            <li>
              <strong>No incluye:</strong> vistas, disparadores, funciones, restricciones CHECK, tipos ENUM, esquemas con nombre ni migraciones de una versión a otra.
            </li>
          </ul>
        </section>
      </main>

      <footer className="pie">
        <p>
          Esquema no guarda ni envía tus datos: el diagrama vive en esta pestaña y solo sale en el archivo que tú descargues. Revisa el SQL antes de correrlo:{' '}
          <button type="button" className="enlace-descargo" onClick={abrirDescargo}>
            descargo de responsabilidad
          </button>
          .{' '}
          <a href="https://github.com/ChristianIvanDev/esquema" rel="noopener" target="_blank">
            Código en GitHub
          </a>
        </p>
      </footer>
      <Importar abierto={importar} cerrar={() => setImportar(false)} leer={leer} />
      <Aviso
        clave="esquema:descargo:v1"
        nombre="Esquema"
        fuenteOficial="la documentación oficial de PostgreSQL, MySQL o SQLite y una prueba en una base de desarrollo"
        especificos={[
          <>
            <strong>Prueba el SQL antes de usarlo con datos reales.</strong> Esquema no hace migraciones ni respaldos: un CREATE TABLE corrido sobre una base que ya existe puede
            fallar o requerir que borres tablas.
          </>,
          <>
            <strong>La lectura de SQL es parcial.</strong> Entiende tablas, llaves, índices y relaciones; ignora vistas, funciones, CHECK y tipos propios, y puede leer mal SQL poco
            común.
          </>,
        ]}
      />
    </div>
  );
}
