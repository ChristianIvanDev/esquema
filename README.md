<img src="public/favicon.svg" width="72" height="72" alt="">

# Esquema

**Dibuja tus tablas, llévate el SQL.** Esquema es un lienzo para diseñar tablas, columnas y relaciones. Escribe el SQL para PostgreSQL, MySQL o SQLite, con las diferencias de cada motor.

También lee el SQL que ya tienes y lo dibuja. Puede ser escrito a mano o un respaldo de pg_dump o mysqldump. Todo pasa en tu navegador.

**Pruébalo:** https://christianivandev.github.io/esquema/

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrama-oscuro.png">
  <img alt="Diagrama de una tienda en línea con cinco tablas unidas por relaciones en notación de pata de gallo, y a la derecha el SQL para PostgreSQL" src="docs/diagrama-claro.png">
</picture>

## Qué hace

- **Lienzo:**
  - arrastras las tablas;
  - te mueves por el fondo y acercas con Ctrl + rueda;
  - mueves una tabla con las flechas del teclado.
  
  Las relaciones se dibujan en notación de pata de gallo, con un círculo cuando la llave foránea acepta nulos.
- **Editor de tablas:**
  - columnas con 16 tipos, largo, precisión y escala;
  - llave primaria, simple o compuesta;
  - nulos, únicos, autoincremental y valor por omisión;
  - relaciones con su acción al borrar y al cambiar;
  - índices.
- **SQL para tres motores:**
  - **Autoincremental:** cada motor tiene el suyo: `SERIAL`, `AUTO_INCREMENT` o `INTEGER PRIMARY KEY AUTOINCREMENT`.
  - **Comillas:** se ponen solo donde hacen falta: mayúsculas en PostgreSQL y palabras reservadas en los tres.
  - **Orden:** las tablas se crean en un orden en que cada una ya encuentra a la que referencia.
  - **Ciclos:** las relaciones que forman un ciclo se agregan con `ALTER TABLE`, salvo en SQLite.
- **Revisión por motor:** avisa antes de que falle el SQL. Por ejemplo:
  - una relación que no apunta a una llave;
  - «dejar en nulo» sobre una columna que no acepta nulos;
  - `AUTO_INCREMENT` fuera de una llave en MySQL;
  - una columna `TEXT` única en MySQL;
  - nombres repetidos o demasiado largos.
- **Lectura de SQL:** entiende `CREATE TABLE`, `CREATE INDEX` y `ALTER TABLE … ADD` de los tres motores, incluidos los respaldos de pg_dump y mysqldump. También reconoce:
  - `nextval()`;
  - los `::tipos`;
  - los comentarios `/*! */`;
  - `ENUM`;
  - `tinyint(1)`;
  - `KEY`.
  
  Adivina el motor y acomoda las tablas por dependencia.
- **Deshacer y rehacer** con Ctrl + Z. El proyecto se guarda en un `.json` que nunca sale de tu computadora.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/tabla-oscuro.png">
  <img alt="La tabla pedidos elegida: sus relaciones resaltadas en el lienzo y en el panel sus columnas con tipo, llave, nulos, únicos y autoincremental" src="docs/tabla-claro.png">
</picture>

## Lo que cambia de un motor a otro

| | PostgreSQL | MySQL | SQLite |
| --- | --- | --- | --- |
| Autoincremental | `SERIAL`, `BIGSERIAL` | `AUTO_INCREMENT` en una llave | `INTEGER PRIMARY KEY AUTOINCREMENT` |
| Comillas | `"Nombre"` (pasa a minúsculas sin ellas) | `` `nombre` `` | `"nombre"` |
| Relaciones en ciclo | `ALTER TABLE … ADD CONSTRAINT` | `ALTER TABLE … ADD CONSTRAINT` | dentro del `CREATE TABLE` |
| Fecha, UUID, JSON | `TIMESTAMP`, `UUID`, `JSONB` | `DATETIME`, `CHAR(36)`, `JSON` | texto |
| Sí o no por omisión | `TRUE` | `TRUE` | `1` |

Cada diferencia tiene su página de la documentación oficial en [FUENTES.md](FUENTES.md).

## Qué no hace

- No incluye vistas, disparadores, funciones, restricciones `CHECK`, tipos `ENUM` ni esquemas con nombre.
- No hace migraciones de una versión a otra: siempre escribe el esquema completo.
- Al leer SQL, ignora todo lo que no sea tablas, llaves, índices y relaciones. Puede leer mal SQL poco común.

## Descargo de responsabilidad

Al abrir Esquema por primera vez tienes que aceptar un descargo:

- el SQL puede tener errores;
- hay que probarlo en una base de desarrollo antes de usarlo con datos reales;
- la lectura de SQL es parcial.

La aceptación se guarda en tu navegador (`localStorage`) con la fecha. Puedes volver a leer el descargo desde el pie de la página.

## Privacidad

Esquema no tiene servidor, cuentas, cookies ni analítica. El diagrama vive en la memoria de la pestaña. En tu navegador solo se guarda que aceptaste el descargo.

## Desarrollo

```sh
npm install
npm run dev        # servidor local
npm test           # pruebas
npm run typecheck
npm run build
npm run capturas   # capturas del README, con el servidor local encendido
```

Hecho con React, TypeScript y Vite, sin librerías de diagramas ni de SQL. Las pruebas cubren:

- el SQL de cada motor;
- una ida y vuelta: escribir el SQL y volver a leerlo da el mismo diagrama en los tres;
- respaldos reales de pg_dump y mysqldump;
- los ciclos;
- las comillas;
- la revisión;
- el archivo de proyecto.

## Licencia

[MIT](LICENSE)
