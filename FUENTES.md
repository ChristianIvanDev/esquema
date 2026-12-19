# Fuentes

Esquema sigue la documentación oficial de cada motor. Estas son las páginas que respaldan cada diferencia que maneja.

## PostgreSQL 17

- [CREATE TABLE](https://www.postgresql.org/docs/17/sql-createtable.html): restricciones de columna y de tabla, `ON DELETE` y `ON UPDATE`, y `CONSTRAINT nombre`.
- [Tipos numéricos](https://www.postgresql.org/docs/17/datatype-numeric.html): `SERIAL`, `BIGSERIAL` y `SMALLSERIAL`. Son un entero con una secuencia como valor por omisión. Por eso, al leer un respaldo de pg_dump, `DEFAULT nextval(…)` se toma como autoincremental.
- [Identificadores](https://www.postgresql.org/docs/17/sql-syntax-lexical.html#SQL-SYNTAX-IDENTIFIERS):
  - los nombres sin comillas se pasan a minúsculas;
  - el máximo es de 63 bytes (`NAMEDATALEN − 1`).
- [ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html): `ADD CONSTRAINT … FOREIGN KEY`, para las relaciones en ciclo.
- [Palabras clave](https://www.postgresql.org/docs/17/sql-keywords-appendix.html).

## MySQL 8.4

- [CREATE TABLE](https://dev.mysql.com/doc/refman/8.4/en/create-table.html): `AUTO_INCREMENT`.
  - Va una sola por tabla.
  - La columna debe estar en un índice.
- [Llaves foráneas](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html):
  - InnoDB rechaza `SET DEFAULT`;
  - las columnas deben tener tipos parecidos.
- [Valores por omisión](https://dev.mysql.com/doc/refman/8.4/en/data-type-defaults.html): `TEXT`, `BLOB` y `JSON` solo aceptan una expresión entre paréntesis, desde la 8.0.13.
- [Índices de prefijo](https://dev.mysql.com/doc/refman/8.4/en/column-indexes.html): un índice sobre `TEXT` o `BLOB` necesita largo. Por eso Esquema no deja que esas columnas sean únicas.
- [Nombres de objetos](https://dev.mysql.com/doc/refman/8.4/en/identifier-length.html): máximo de 64 caracteres, y comillas invertidas.

## SQLite

- [CREATE TABLE](https://www.sqlite.org/lang_createtable.html) y [ROWID](https://www.sqlite.org/rowidtable.html): una columna `INTEGER PRIMARY KEY` es el rowid.
- [AUTOINCREMENT](https://www.sqlite.org/autoinc.html): solo vale en una `INTEGER PRIMARY KEY`.
- [Tipos y afinidades](https://www.sqlite.org/datatype3.html):
  - no hay tipos propios de fecha, booleano, UUID ni JSON;
  - el nombre del tipo decide la afinidad.
- [ALTER TABLE](https://www.sqlite.org/lang_altertable.html): no permite agregar restricciones, así que todas las llaves foráneas van dentro de su `CREATE TABLE`.
- [Llaves foráneas](https://www.sqlite.org/foreignkeys.html):
  - se revisan solo con `PRAGMA foreign_keys = ON`;
  - la tabla referida no tiene que existir al crear la que la referencia.

## Notación del diagrama

Las relaciones usan la notación de pata de gallo, en uso común desde los años setenta:

- tres líneas del lado de la tabla que tiene la llave foránea, que son los muchos;
- una raya del lado de la tabla referida, que es el uno;
- un círculo cuando la llave foránea acepta nulos, que vuelve opcional la relación.
