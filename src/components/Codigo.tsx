import { useState, type ReactNode } from 'react';
import { DIALECTOS, type Dialecto } from '../core/modelo';
import type { Problema } from '../core/revisar';
import { descargar } from '../formato';

const CLAVES = /^(CREATE|TABLE|INDEX|UNIQUE|PRIMARY|KEY|FOREIGN|REFERENCES|CONSTRAINT|NOT|NULL|DEFAULT|ON|DELETE|UPDATE|CASCADE|RESTRICT|SET|NO|ACTION|ALTER|ADD|PRAGMA|AUTOINCREMENT|AUTO_INCREMENT|ENGINE|CHARSET)$/;

/** Colorea el SQL con elementos de React, sin insertar HTML. */
function colorear(sql: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(--[^\n]*)|('(?:[^']|'')*')|("(?:[^"]|"")*"|`[^`]*`)|(\b\d+\b)|([A-Za-z_][A-Za-z0-9_]*)|([^A-Za-z0-9_'"`-]+|-)/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(sql))) {
    const [t, com, cad, nom, num, pal] = m;
    if (com) out.push(<span key={k++} className="s-com">{t}</span>);
    else if (cad) out.push(<span key={k++} className="s-cad">{t}</span>);
    else if (nom) out.push(<span key={k++} className="s-nom">{t}</span>);
    else if (num) out.push(<span key={k++} className="s-num">{t}</span>);
    else if (pal && CLAVES.test(pal)) out.push(<span key={k++} className="s-pal">{t}</span>);
    else if (pal && /^[A-Z][A-Z0-9_]*$/.test(pal)) out.push(<span key={k++} className="s-tipo">{t}</span>);
    else out.push(t);
  }
  return out;
}

interface Props {
  sql: string;
  dialecto: Dialecto;
  setDialecto: (d: Dialecto) => void;
  problemas: Problema[];
  elegir: (id: string) => void;
}

export function Codigo({ sql, dialecto, setDialecto, problemas, elegir }: Props) {
  const [copiado, setCopiado] = useState(false);
  const errores = problemas.filter((p) => p.nivel === 'error');
  const avisos = problemas.filter((p) => p.nivel === 'aviso');
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <div className="codigo">
      <div className="segmentos" role="group" aria-label="Motor de base de datos">
        {DIALECTOS.map((d) => (
          <button key={d.id} type="button" className="segmento" aria-pressed={d.id === dialecto} onClick={() => setDialecto(d.id)}>
            {d.nombre}
          </button>
        ))}
      </div>
      {problemas.length > 0 ? (
        <div className="problemas">
          <p className="problemas__cuenta">
            {errores.length > 0 && <span className="insignia insignia--mal">{errores.length} {errores.length === 1 ? 'error' : 'errores'}</span>}
            {avisos.length > 0 && <span className="insignia insignia--aviso">{avisos.length} {avisos.length === 1 ? 'aviso' : 'avisos'}</span>}
            {errores.length > 0 && <span className="problemas__nota">Con errores, el SQL fallará al correrlo.</span>}
          </p>
          <ul>
            {[...errores, ...avisos].slice(0, 60).map((p, i) => (
              <li key={i} className={`problema problema--${p.nivel}`}>
                {p.tabla ? (
                  <button type="button" className="enlace" onClick={() => elegir(p.tabla!)}>
                    {p.texto}
                  </button>
                ) : (
                  p.texto
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="problemas problemas--limpio">Sin errores ni avisos para {DIALECTOS.find((d) => d.id === dialecto)!.nombre}.</p>
      )}
      <div className="codigo__acciones">
        <button type="button" className="boton boton--chico" onClick={copiar}>
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
        <button type="button" className="boton boton--chico boton--quieto" onClick={() => descargar(`esquema-${dialecto}.sql`, sql, 'application/sql')}>
          Descargar .sql
        </button>
      </div>
      <pre className="codigo__sql" tabIndex={0} aria-label={`SQL para ${dialecto}`}>
        <code>{colorear(sql)}</code>
      </pre>
    </div>
  );
}
