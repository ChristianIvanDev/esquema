import { describe, expect, test } from 'vitest';
import { ejemplo } from '../ejemplo';
import { leerSql } from '../lector';
import { columna, nuevoId, type Dialecto, type Esquema } from '../modelo';
import { aSql, nombreSql } from '../sql';
import { revisar } from '../revisar';
import { aProyecto, deProyecto } from '../proyecto';

const resumen = (e: Esquema) => ({
  tablas: e.tablas.map((t) => [t.nombre, t.columnas.map((c) => [c.nombre, c.tipo, c.largo ?? null, c.precision ?? null, c.escala ?? null, c.pk, c.nulo, c.unico, c.autoinc, c.defecto ?? null])]),
  relaciones: e.relaciones.map((r) => {
    const de = e.tablas.find((t) => t.id === r.desde)!;
    const a = e.tablas.find((t) => t.id === r.hacia)!;
    return [de.nombre, r.columnas.map((c) => de.columnas.find((k) => k.id === c)!.nombre), a.nombre, r.referidas.map((c) => a.columnas.find((k) => k.id === c)!.nombre), r.alBorrar];
  }),
  indices: e.indices.map((i) => [i.nombre, i.unico, i.columnas.length]),
});

describe('SQL por motor', () => {
  test('PostgreSQL: SERIAL, llave compuesta, relaciones en orden y el índice al final', () => {
    const sql = aSql(ejemplo(), 'postgres');
    expect(sql).toContain('  id SERIAL PRIMARY KEY,');
    expect(sql).toContain('  id BIGSERIAL PRIMARY KEY,');
    expect(sql).toContain("  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',");
    expect(sql).toContain('  PRIMARY KEY (pedido_id, producto_id),');
    expect(sql).toContain('CONSTRAINT fk_partidas_pedido_id FOREIGN KEY (pedido_id) REFERENCES pedidos (id) ON DELETE CASCADE');
    expect(sql).toContain('CONSTRAINT fk_categorias_padre_id FOREIGN KEY (padre_id) REFERENCES categorias (id) ON DELETE SET NULL');
    expect(sql.trim().endsWith('CREATE INDEX idx_pedidos_cliente_creado ON pedidos (cliente_id, creado);')).toBe(true);
    // pedidos se crea antes que partidas, que la referencia
    expect(sql.indexOf('CREATE TABLE pedidos')).toBeLessThan(sql.indexOf('CREATE TABLE partidas'));
    expect(sql.indexOf('CREATE TABLE clientes')).toBeLessThan(sql.indexOf('CREATE TABLE pedidos'));
  });
  test('MySQL: AUTO_INCREMENT, InnoDB y comillas invertidas en palabras reservadas', () => {
    const e = ejemplo();
    e.tablas[3].nombre = 'order';
    const sql = aSql(e, 'mysql');
    expect(sql).toContain('  id INT PRIMARY KEY AUTO_INCREMENT,');
    expect(sql).toContain('CREATE TABLE `order` (');
    expect(sql).toContain('REFERENCES `order` (id) ON DELETE CASCADE');
    expect(sql).toContain(') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;');
    expect(sql).toContain('  activo BOOLEAN NOT NULL DEFAULT TRUE,');
  });
  test('SQLite: INTEGER PRIMARY KEY AUTOINCREMENT, booleano 1 y llaves en línea', () => {
    const sql = aSql(ejemplo(), 'sqlite');
    expect(sql).toContain('PRAGMA foreign_keys = ON;');
    expect(sql).toContain('  id INTEGER PRIMARY KEY AUTOINCREMENT,');
    expect(sql).toContain('  activo BOOLEAN NOT NULL DEFAULT 1,');
    expect(sql).not.toContain('ALTER TABLE');
  });
  test('un ciclo entre dos tablas: ALTER TABLE en PostgreSQL y MySQL', () => {
    const a = { id: nuevoId('t'), nombre: 'empleados', x: 0, y: 0, columnas: [columna('id', 'entero', { pk: true, nulo: false }), columna('area_id', 'entero')] };
    const b = { id: nuevoId('t'), nombre: 'areas', x: 0, y: 0, columnas: [columna('id', 'entero', { pk: true, nulo: false }), columna('jefe_id', 'entero')] };
    const e: Esquema = {
      tablas: [a, b],
      relaciones: [
        { id: 'r1', desde: a.id, columnas: [a.columnas[1].id], hacia: b.id, referidas: [b.columnas[0].id], alBorrar: 'NO ACTION', alActualizar: 'NO ACTION' },
        { id: 'r2', desde: b.id, columnas: [b.columnas[1].id], hacia: a.id, referidas: [a.columnas[0].id], alBorrar: 'NO ACTION', alActualizar: 'NO ACTION' },
      ],
      indices: [],
    };
    for (const d of ['postgres', 'mysql'] as Dialecto[]) {
      const sql = aSql(e, d);
      expect(sql.match(/ALTER TABLE/g)).toHaveLength(1);
      expect(sql).toMatch(/ALTER TABLE \S+ ADD CONSTRAINT fk_\w+ FOREIGN KEY/);
    }
    expect(aSql(e, 'sqlite')).not.toContain('ALTER TABLE');
  });
  test('comillas: PostgreSQL cita mayúsculas, todos citan reservadas', () => {
    expect(nombreSql('Clientes', 'postgres')).toBe('"Clientes"');
    expect(nombreSql('Clientes', 'mysql')).toBe('Clientes');
    expect(nombreSql('user', 'sqlite')).toBe('"user"');
    expect(nombreSql('fecha de alta', 'mysql')).toBe('`fecha de alta`');
    expect(nombreSql('a"b', 'postgres')).toBe('"a""b"');
  });
});

describe('ida y vuelta: escribir y volver a leer da el mismo diagrama', () => {
  for (const d of ['postgres', 'mysql', 'sqlite'] as Dialecto[]) {
    test(d, () => {
      const e = ejemplo();
      const l = leerSql(aSql(e, d));
      const esperado = resumen(e) as unknown as { tablas: [string, unknown[][]][] };
      if (d === 'sqlite') {
        // SQLite no tiene AUTOINCREMENT fuera del rowid: pedidos.id es BIGINT y el rowid es INTEGER
        esperado.tablas[3][1][0][1] = 'entero';
        // y el booleano se escribe como 1
        esperado.tablas[1][1][4][9] = '1';
      }
      expect(resumen(l.esquema)).toEqual(esperado);
      expect(l.dialecto).toBe(d);
      expect(l.avisos).toEqual([]);
    });
  }
});

describe('lectura de SQL de otros lados', () => {
  test('respaldo de pg_dump: nextval, ::tipos y llaves por ALTER TABLE ONLY', () => {
    const l = leerSql(`
      -- PostgreSQL database dump
      SET statement_timeout = 0;
      CREATE TABLE public.autores (
          id integer NOT NULL,
          nombre character varying(100) NOT NULL,
          pais character varying(2) DEFAULT 'MX'::character varying,
          alta timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE SEQUENCE public.autores_id_seq AS integer START WITH 1;
      ALTER TABLE ONLY public.autores ALTER COLUMN id SET DEFAULT nextval('public.autores_id_seq'::regclass);
      CREATE TABLE public.libros (
          id bigint DEFAULT nextval('libros_id_seq'::regclass) NOT NULL,
          autor_id integer,
          titulo text NOT NULL,
          etiquetas text[]
      );
      INSERT INTO public.autores VALUES (1, 'Rulfo', 'MX', now());
      ALTER TABLE ONLY public.autores ADD CONSTRAINT autores_pkey PRIMARY KEY (id);
      ALTER TABLE ONLY public.libros ADD CONSTRAINT libros_pkey PRIMARY KEY (id);
      ALTER TABLE ONLY public.libros
          ADD CONSTRAINT libros_autor_id_fkey FOREIGN KEY (autor_id) REFERENCES public.autores(id) ON DELETE SET NULL;
      CREATE INDEX libros_titulo_idx ON public.libros USING btree (titulo);
      CREATE UNIQUE INDEX autores_nombre_lower ON public.autores (lower(nombre));
    `);
    const [autores, libros] = l.esquema.tablas;
    expect(autores.columnas.map((c) => [c.nombre, c.tipo, c.pk, c.defecto ?? null])).toEqual([
      ['id', 'entero', true, null],
      ['nombre', 'varchar', false, null],
      ['pais', 'varchar', false, "'MX'"],
      ['alta', 'marca_tiempo', false, 'now()'],
    ]);
    expect(libros.columnas[0]).toMatchObject({ tipo: 'entero_grande', pk: true, autoinc: true });
    expect(libros.columnas[0].defecto).toBeUndefined();
    expect(libros.columnas[3].tipo).toBe('json');
    expect(resumen(l.esquema).relaciones).toEqual([['libros', ['autor_id'], 'autores', ['id'], 'SET NULL']]);
    expect(l.esquema.indices.map((i) => i.nombre)).toEqual(['libros_titulo_idx']);
    expect(l.avisos.some((a) => a.includes('expresiones'))).toBe(true);
    expect(l.ignoradas.get('INSERT')).toBe(1);
    expect(l.ignoradas.get('CREATE SEQUENCE')).toBe(1);
    expect(l.dialecto).toBe('postgres');
  });
  test('respaldo de mysqldump: comentarios /*! */, KEY, ENUM, tinyint(1) y opciones de tabla', () => {
    const l = leerSql(`
      /*!40101 SET NAMES utf8mb4 */;
      DROP TABLE IF EXISTS \`usuarios\`;
      CREATE TABLE \`usuarios\` (
        \`id\` int unsigned NOT NULL AUTO_INCREMENT,
        \`correo\` varchar(254) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`rol\` enum('admin','editor') NOT NULL DEFAULT 'editor',
        \`activo\` tinyint(1) NOT NULL DEFAULT '1',
        \`creado\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'alta',
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`correo_unico\` (\`correo\`),
        KEY \`idx_rol\` (\`rol\`)
      ) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb4;
      CREATE TABLE \`notas\` (
        \`id\` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
        \`usuario_id\` int unsigned NOT NULL,
        \`texto\` text,
        CONSTRAINT \`notas_usuario\` FOREIGN KEY (\`usuario_id\`) REFERENCES \`usuarios\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    const u = l.esquema.tablas[0];
    expect(u.columnas.map((c) => [c.nombre, c.tipo, c.pk, c.unico, c.autoinc, c.defecto ?? null])).toEqual([
      ['id', 'entero', true, false, true, null],
      ['correo', 'varchar', false, true, false, null],
      ['rol', 'varchar', false, false, false, "'editor'"],
      ['activo', 'booleano', false, false, false, "'1'"],
      ['creado', 'fecha_hora', false, false, false, 'CURRENT_TIMESTAMP'],
    ]);
    expect(u.columnas[2].largo).toBe(6);
    expect(l.esquema.relaciones[0]).toMatchObject({ nombre: 'notas_usuario', alBorrar: 'CASCADE', alActualizar: 'CASCADE' });
    expect(l.esquema.indices.map((i) => i.nombre)).toEqual(['idx_rol']);
    expect(l.dialecto).toBe('mysql');
    expect(l.ignoradas.get('DROP')).toBe(1);
  });
  test('SQLite con REFERENCES en línea sin columna: apunta a la llave primaria', () => {
    const l = leerSql(`CREATE TABLE a (id INTEGER PRIMARY KEY AUTOINCREMENT, x);
      CREATE TABLE "b c" (id integer primary key, a_id integer references a on delete cascade, check (id > 0)) WITHOUT ROWID;`);
    expect(l.esquema.tablas.map((t) => t.nombre)).toEqual(['a', 'b c']);
    expect(l.esquema.tablas[0].columnas[1]).toMatchObject({ nombre: 'x', tipo: 'texto' });
    expect(resumen(l.esquema).relaciones).toEqual([['b c', ['a_id'], 'a', ['id'], 'CASCADE']]);
    expect(l.dialecto).toBe('sqlite');
  });
  test('relación hacia una tabla que no está: se avisa y se omite', () => {
    const l = leerSql('CREATE TABLE x (id int primary key, y_id int references y(id));');
    expect(l.esquema.relaciones).toEqual([]);
    expect(l.avisos[0]).toMatch(/y.*no está/);
  });
  test('el acomodo pone a la izquierda las tablas a las que otras apuntan', () => {
    const e = ejemplo();
    const x = (n: string) => e.tablas.find((t) => t.nombre === n)!.x;
    expect(x('categorias')).toBeLessThan(x('productos'));
    expect(x('clientes')).toBeLessThan(x('pedidos'));
    expect(x('pedidos')).toBeLessThan(x('partidas'));
  });
});

describe('revisión', () => {
  test('el ejemplo no tiene problemas en ningún motor', () => {
    for (const d of ['postgres', 'mysql', 'sqlite'] as Dialecto[]) expect(revisar(ejemplo(), d)).toEqual([]);
  });
  test('errores típicos', () => {
    const e = ejemplo();
    const [cat, prod] = e.tablas;
    cat.columnas[1].nombre = 'id';
    prod.columnas[5].nulo = false; // categoria_id NOT NULL con ON DELETE SET NULL
    prod.columnas[1].tipo = 'texto';
    prod.columnas[3].escala = 20;
    e.tablas.push({ id: 'tx', nombre: 'productos', x: 0, y: 0, columnas: [] });
    const textos = revisar(e, 'mysql').filter((p) => p.nivel === 'error').map((p) => p.texto);
    expect(textos).toEqual(
      expect.arrayContaining([
        'Hay más de una tabla llamada productos.',
        'categorias tiene más de una columna llamada id.',
        'productos.precio: la escala debe estar entre 0 y la precisión (12).',
        'productos.sku: MySQL no puede hacer única una columna TEXT o BLOB sin largo; usa texto con límite.',
        'productos → categorias: «Dejar en nulo» necesita que categoria_id acepte nulos.',
        'productos no tiene columnas.',
      ]),
    );
  });
  test('referencia a una columna que no es llave ni única, y tipos distintos', () => {
    const e = ejemplo();
    const r = e.relaciones[2]; // pedidos.cliente_id → clientes.id
    const cli = e.tablas.find((t) => t.id === r.hacia)!;
    r.referidas = [cli.columnas[2].id]; // nombre
    const p = revisar(e, 'postgres').map((x) => x.texto);
    expect(p).toContain('pedidos → clientes: las columnas referidas deben ser la llave primaria de clientes o ser únicas.');
    expect(p).toContain('pedidos.cliente_id es entero y clientes.nombre es texto con límite.');
  });
  test('autoincremental: MySQL lo pide en una llave, SQLite solo en el rowid', () => {
    const e = ejemplo();
    const cli = e.tablas[2];
    cli.columnas[0].pk = false;
    cli.columnas[1].pk = true;
    expect(revisar(e, 'mysql').some((p) => p.texto.includes('AUTO_INCREMENT debe ser llave'))).toBe(true);
    expect(revisar(e, 'sqlite').some((p) => p.texto.includes('aquí se omite'))).toBe(true);
  });
  test('punto y coma en un valor por omisión', () => {
    const e = ejemplo();
    e.tablas[0].columnas[1].defecto = "'x'; DROP TABLE y";
    expect(revisar(e, 'postgres')[0]).toMatchObject({ nivel: 'error' });
  });
});

describe('proyecto', () => {
  test('se guarda y se abre igual', () => {
    const e = ejemplo();
    expect(deProyecto(aProyecto(e))).toEqual(e);
  });
  test('rechaza lo que no es suyo y limpia lo inválido', () => {
    expect(deProyecto('{"formato":"otro"}')).toBeNull();
    expect(deProyecto('no es json')).toBeNull();
    const p = deProyecto(JSON.stringify({ formato: 'esquema', v: 1, tablas: [{ id: 't1', nombre: 'x'.repeat(500), x: 'a', columnas: [{ id: 'c1', tipo: 'inventado' }, { id: 'c2', tipo: 'entero', largo: -3 }] }], relaciones: [{ id: 'r', desde: 't1', hacia: 'nada', columnas: ['c2'] }] }))!;
    expect(p.tablas[0].nombre).toHaveLength(64);
    expect(p.tablas[0].x).toBe(0);
    expect(p.tablas[0].columnas.map((c) => c.id)).toEqual(['c2']);
    expect(p.tablas[0].columnas[0].largo).toBeUndefined();
    expect(p.relaciones).toEqual([]);
  });
});
