import { useEffect, useRef, useState } from 'react';
import { LIMITE_SQL } from '../core/lector';

interface Props {
  abierto: boolean;
  cerrar: () => void;
  leer: (sql: string) => void;
}

const MUESTRA = `CREATE TABLE autores (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL
);

CREATE TABLE libros (
  id SERIAL PRIMARY KEY,
  autor_id INTEGER REFERENCES autores (id) ON DELETE CASCADE,
  titulo TEXT NOT NULL
);`;

export function Importar({ abierto, cerrar, leer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  const desdeArchivo = async (f: File) => {
    if (f.size > LIMITE_SQL) return setError('El archivo pasa de 2 MB. Exporta solo la estructura (pg_dump --schema-only o mysqldump --no-data).');
    setError('');
    setTexto(await f.text());
  };

  return (
    <dialog ref={ref} className="importar" aria-labelledby="importar-titulo" onClose={cerrar}>
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (!texto.trim()) return setError('Pega o abre un SQL primero.');
          leer(texto);
          setTexto('');
          setError('');
        }}
      >
        <h2 id="importar-titulo">Leer SQL</h2>
        <p className="importar__nota">
          Entiende CREATE TABLE, CREATE INDEX y ALTER TABLE … ADD de PostgreSQL, MySQL y SQLite, incluidos los respaldos de pg_dump y mysqldump. Lo demás se ignora. El diagrama
          actual se reemplaza; puedes deshacerlo.
        </p>
        <label className="oculto" htmlFor="importar-texto">
          SQL
        </label>
        <textarea id="importar-texto" className="entrada mono importar__texto" value={texto} maxLength={LIMITE_SQL} spellCheck={false} placeholder={MUESTRA} onChange={(e) => setTexto(e.target.value)} />
        {error && (
          <p className="importar__error" role="alert">
            {error}
          </p>
        )}
        <div className="importar__acciones">
          <button type="button" className="boton boton--quieto" onClick={() => archivo.current?.click()}>
            Abrir archivo .sql
          </button>
          <span className="importar__espacio" />
          <button type="button" className="boton boton--quieto" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="boton boton--principal">
            Dibujar
          </button>
        </div>
        <input ref={archivo} type="file" accept=".sql,.txt,text/plain,application/sql" className="oculto" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) desdeArchivo(f); e.target.value = ''; }} />
      </form>
    </dialog>
  );
}
