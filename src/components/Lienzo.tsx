import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { alto, ANCHO, CABEZA, FILA } from '../core/acomodo';
import { ACCIONES, buscarTabla, tipoCorto, type Esquema, type Relacion, type Tabla } from '../core/modelo';

interface Props {
  esquema: Esquema;
  seleccion: string | null;
  elegir: (id: string | null) => void;
  /** inicio: true al empezar un arrastre, para que deshacer lo cuente como un solo paso */
  mover: (id: string, x: number, y: number, inicio: boolean) => void;
}

export interface LienzoApi {
  ajustar: () => void;
  centro: () => { x: number; y: number };
  mostrar: (id: string) => void;
}

interface Vista {
  x: number;
  y: number;
  z: number;
}

const REJILLA = 10;
const redondear = (v: number) => Math.round(v / REJILLA) * REJILLA;
const ACCION = new Map(ACCIONES.map((a) => [a.id, a.nombre.toLowerCase()]));

/** Centro vertical de la fila de una columna, en coordenadas del plano. */
const filaY = (t: Tabla, colId: string) => {
  const i = Math.max(0, t.columnas.findIndex((c) => c.id === colId));
  return t.y + CABEZA + i * FILA + FILA / 2;
};

function trazo(e: Esquema, r: Relacion) {
  const de = buscarTabla(e, r.desde);
  const a = buscarTabla(e, r.hacia);
  if (!de || !a) return null;
  const y1 = filaY(de, r.columnas[0]);
  const y2 = filaY(a, r.referidas[0]);
  let x1: number, x2: number, s1: number, s2: number;
  if (de === a) {
    x1 = x2 = de.x + ANCHO;
    s1 = s2 = 1;
  } else if (de.x + ANCHO + 30 < a.x) {
    x1 = de.x + ANCHO;
    x2 = a.x;
    s1 = 1;
    s2 = -1;
  } else if (a.x + ANCHO + 30 < de.x) {
    x1 = de.x;
    x2 = a.x + ANCHO;
    s1 = -1;
    s2 = 1;
  } else {
    // Una sobre otra: las dos salen por la derecha
    x1 = de.x + ANCHO;
    x2 = a.x + ANCHO;
    s1 = s2 = 1;
  }
  const k = s1 === s2 ? 46 + Math.abs(x1 - x2) / 2 : Math.max(44, Math.abs(x2 - x1) / 2);
  const d = `M ${x1} ${y1} C ${x1 + s1 * k} ${y1}, ${x2 + s2 * k} ${y2}, ${x2} ${y2}`;
  // Pata de gallo del lado de la tabla hija (muchos) y raya del lado de la tabla referida (uno)
  const pata = `M ${x1 + s1 * 14} ${y1} L ${x1} ${y1 - 7} M ${x1 + s1 * 14} ${y1} L ${x1} ${y1 + 7} M ${x1 + s1 * 14} ${y1} L ${x1} ${y1}`;
  const raya = `M ${x2 + s2 * 9} ${y2 - 7} L ${x2 + s2 * 9} ${y2 + 7}`;
  const nula = de.columnas.filter((c) => r.columnas.includes(c.id)).some((c) => c.nulo && !c.pk);
  return { d, pata, raya, opcional: { x: x2 + s2 * 18, y: y2 }, nula, de, a };
}

export const Lienzo = forwardRef<LienzoApi, Props>(function Lienzo({ esquema, seleccion, elegir, mover }, ref) {
  const caja = useRef<HTMLDivElement>(null);
  const [vista, setVista] = useState<Vista>({ x: 0, y: 0, z: 1 });
  const vistaRef = useRef(vista);
  vistaRef.current = vista;
  const arrastre = useRef<null | { tipo: 'tabla' | 'plano'; id?: string; px: number; py: number; ox: number; oy: number; movio: boolean }>(null);

  const ajustar = () => {
    const el = caja.current;
    if (!el || !esquema.tablas.length) return setVista({ x: 0, y: 0, z: 1 });
    const x0 = Math.min(...esquema.tablas.map((t) => t.x));
    const y0 = Math.min(...esquema.tablas.map((t) => t.y));
    const x1 = Math.max(...esquema.tablas.map((t) => t.x + ANCHO));
    const y1 = Math.max(...esquema.tablas.map((t) => t.y + alto(t)));
    const m = 24;
    const z = Math.min(1.1, Math.max(0.25, Math.min((el.clientWidth - m * 2) / (x1 - x0 + 50), (el.clientHeight - m * 2) / (y1 - y0))));
    setVista({ z, x: (el.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: Math.max(m, (el.clientHeight - (y1 - y0) * z) / 3) - y0 * z });
  };

  useImperativeHandle(ref, () => ({
    ajustar,
    centro: () => {
      const el = caja.current;
      const v = vistaRef.current;
      return { x: redondear(((el?.clientWidth ?? 600) / 2 - v.x) / v.z - ANCHO / 2), y: redondear(((el?.clientHeight ?? 400) / 3 - v.y) / v.z) };
    },
    mostrar: (id) => {
      const t = buscarTabla(esquema, id);
      const el = caja.current;
      if (!t || !el) return;
      const v = vistaRef.current;
      const sx = t.x * v.z + v.x;
      const sy = t.y * v.z + v.y;
      if (sx < 0 || sy < 0 || sx + ANCHO * v.z > el.clientWidth || sy + 80 > el.clientHeight)
        setVista({ ...v, x: el.clientWidth / 2 - (t.x + ANCHO / 2) * v.z, y: el.clientHeight / 3 - t.y * v.z });
    },
  }));

  // Encuadrar al cargar un diagrama nuevo (cambia la cantidad o los ids de las tablas)
  const firma = esquema.tablas.map((t) => t.id).join(',');
  const ultimaFirma = useRef('');
  useEffect(() => {
    const ids = firma.split(',');
    const antes = ultimaFirma.current.split(',');
    const nuevo = !ultimaFirma.current || !ids.some((id) => antes.includes(id));
    ultimaFirma.current = firma;
    if (nuevo) ajustar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);

  const zoom = (factor: number, cx?: number, cy?: number) => {
    const el = caja.current;
    setVista((v) => {
      const z = Math.min(2, Math.max(0.2, v.z * factor));
      const px = cx ?? (el?.clientWidth ?? 0) / 2;
      const py = cy ?? (el?.clientHeight ?? 0) / 2;
      return { z, x: px - ((px - v.x) * z) / v.z, y: py - ((py - v.y) * z) / v.z };
    });
  };

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const rueda = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      if (ev.ctrlKey || ev.metaKey) zoom(Math.exp(-ev.deltaY / 300), ev.clientX - r.left, ev.clientY - r.top);
      else setVista((v) => ({ ...v, x: v.x - ev.deltaX, y: v.y - ev.deltaY }));
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, []);

  const bajar = (ev: React.PointerEvent, id?: string) => {
    if (ev.button !== 0) return;
    const t = id ? buscarTabla(esquema, id) : undefined;
    try {
      (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    } catch {
      // Sin puntero activo (eventos sintéticos): el arrastre sigue sin captura
    }
    arrastre.current = t
      ? { tipo: 'tabla', id, px: ev.clientX, py: ev.clientY, ox: t.x, oy: t.y, movio: false }
      : { tipo: 'plano', px: ev.clientX, py: ev.clientY, ox: vista.x, oy: vista.y, movio: false };
    ev.stopPropagation();
  };
  const moverPuntero = (ev: React.PointerEvent) => {
    const a = arrastre.current;
    if (!a) return;
    const dx = ev.clientX - a.px;
    const dy = ev.clientY - a.py;
    if (!a.movio && Math.hypot(dx, dy) < 4) return;
    const inicio = !a.movio;
    a.movio = true;
    if (a.tipo === 'tabla') mover(a.id!, redondear(a.ox + dx / vista.z), redondear(a.oy + dy / vista.z), inicio);
    else setVista((v) => ({ ...v, x: a.ox + dx, y: a.oy + dy }));
  };
  const soltar = () => {
    const a = arrastre.current;
    arrastre.current = null;
    if (a && !a.movio) elegir(a.tipo === 'tabla' ? a.id! : null);
  };

  const teclas = (ev: React.KeyboardEvent, t: Tabla) => {
    const paso = ev.shiftKey ? 50 : REJILLA;
    const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[ev.key];
    if (d) {
      ev.preventDefault();
      mover(t.id, t.x + d[0], t.y + d[1], !ev.repeat);
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      elegir(t.id);
    }
  };

  const relacionadas = new Set(seleccion ? esquema.relaciones.filter((r) => r.desde === seleccion || r.hacia === seleccion).map((r) => r.id) : []);
  const fks = new Set(esquema.relaciones.flatMap((r) => r.columnas));

  return (
    <div className="lienzo" ref={caja} onPointerDown={(e) => bajar(e)} onPointerMove={moverPuntero} onPointerUp={soltar} onPointerCancel={soltar}>
      <div className="plano" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        <svg className="lineas" width="1" height="1" aria-hidden="true">
          {esquema.relaciones
            .slice()
            .sort((a, b) => Number(relacionadas.has(a.id)) - Number(relacionadas.has(b.id)))
            .map((r) => {
              const t = trazo(esquema, r);
              if (!t) return null;
              const clase = `linea${relacionadas.has(r.id) ? ' linea--activa' : ''}`;
              const colDe = r.columnas.map((id) => t.de.columnas.find((c) => c.id === id)?.nombre).join(', ');
              const colA = r.referidas.map((id) => t.a.columnas.find((c) => c.id === id)?.nombre).join(', ');
              return (
                <g key={r.id} className={clase}>
                  <path className="linea__toque" d={t.d} onPointerDown={(e) => { e.stopPropagation(); elegir(r.desde); }}>
                    <title>{`${t.de.nombre}.${colDe} → ${t.a.nombre}.${colA}\nAl borrar: ${ACCION.get(r.alBorrar)}`}</title>
                  </path>
                  <path className="linea__trazo" d={t.d} />
                  <path className="linea__trazo" d={t.pata} />
                  <path className="linea__trazo" d={t.raya} />
                  {t.nula ? <circle className="linea__cero" cx={t.opcional.x} cy={t.opcional.y} r={4} /> : <path className="linea__trazo" d={`M ${t.opcional.x} ${t.opcional.y - 7} L ${t.opcional.x} ${t.opcional.y + 7}`} />}
                </g>
              );
            })}
        </svg>
        {esquema.tablas.map((t) => (
          <div key={t.id} className={`ficha${t.id === seleccion ? ' ficha--elegida' : ''}`} style={{ left: t.x, top: t.y, width: ANCHO }}>
            <button
              type="button"
              className="ficha__cabeza"
              style={{ height: CABEZA }}
              onPointerDown={(e) => bajar(e, t.id)}
              onKeyDown={(e) => teclas(e, t)}
              aria-pressed={t.id === seleccion}
            >
              <span className="oculto">Tabla </span>
              <span className="ficha__nombre">{t.nombre || 'sin nombre'}</span>
              <span className="oculto">, </span>
              <span className="ficha__cuenta">{t.columnas.length}</span>
              <span className="oculto"> columnas. Flechas para moverla, Enter para editarla.</span>
            </button>
            <ul className="ficha__columnas" onPointerDown={(e) => bajar(e, t.id)}>
              {t.columnas.map((c) => (
                <li key={c.id} style={{ height: FILA }} className={c.pk ? 'es-llave' : undefined}>
                  <span className="ficha__marca" aria-hidden="true">
                    {c.pk ? 'PK' : fks.has(c.id) ? 'FK' : c.unico ? 'UQ' : ''}
                  </span>
                  <span className="ficha__col">{c.nombre || '—'}</span>
                  <span className="ficha__tipo">
                    {tipoCorto(c)}
                    {c.nulo && !c.pk ? '?' : ''}
                  </span>
                </li>
              ))}
              {!t.columnas.length && (
                <li style={{ height: FILA }} className="ficha__vacia">
                  Sin columnas
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
      <div className="lienzo__controles" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" className="boton boton--chico boton--quieto" onClick={() => zoom(1 / 1.2)} aria-label="Alejar">
          −
        </button>
        <span className="lienzo__zoom" aria-live="polite">
          {Math.round(vista.z * 100)} %
        </span>
        <button type="button" className="boton boton--chico boton--quieto" onClick={() => zoom(1.2)} aria-label="Acercar">
          +
        </button>
        <button type="button" className="boton boton--chico boton--quieto" onClick={ajustar}>
          Ajustar
        </button>
      </div>
    </div>
  );
});
