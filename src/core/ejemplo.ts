import { columna, nuevoId, type Esquema, type Relacion } from './modelo';
import { acomodar } from './acomodo';

/** Una tienda en línea pequeña: categorías con subcategorías, productos, clientes, pedidos y sus partidas. */
export function ejemplo(): Esquema {
  const id = () => columna('id', 'entero', { pk: true, nulo: false, autoinc: true });
  const cat = { id: nuevoId('t'), nombre: 'categorias', x: 0, y: 0, columnas: [id(), columna('nombre', 'varchar', { largo: 80, nulo: false }), columna('padre_id', 'entero')] };
  const prod = {
    id: nuevoId('t'), nombre: 'productos', x: 0, y: 0,
    columnas: [
      id(),
      columna('sku', 'varchar', { largo: 30, nulo: false, unico: true }),
      columna('nombre', 'varchar', { largo: 120, nulo: false }),
      columna('precio', 'decimal', { precision: 12, escala: 2, nulo: false }),
      columna('activo', 'booleano', { nulo: false, defecto: 'TRUE' }),
      columna('categoria_id', 'entero'),
    ],
  };
  const cli = {
    id: nuevoId('t'), nombre: 'clientes', x: 0, y: 0,
    columnas: [
      id(),
      columna('rfc', 'char', { largo: 13, unico: true }),
      columna('nombre', 'varchar', { largo: 120, nulo: false }),
      columna('correo', 'varchar', { largo: 254, nulo: false, unico: true }),
      columna('alta', 'fecha_hora', { nulo: false, defecto: 'CURRENT_TIMESTAMP' }),
    ],
  };
  const ped = {
    id: nuevoId('t'), nombre: 'pedidos', x: 0, y: 0,
    columnas: [
      columna('id', 'entero_grande', { pk: true, nulo: false, autoinc: true }),
      columna('cliente_id', 'entero', { nulo: false }),
      columna('estado', 'varchar', { largo: 20, nulo: false, defecto: "'pendiente'" }),
      columna('total', 'decimal', { precision: 12, escala: 2, nulo: false, defecto: '0' }),
      columna('creado', 'fecha_hora', { nulo: false, defecto: 'CURRENT_TIMESTAMP' }),
    ],
  };
  const par = {
    id: nuevoId('t'), nombre: 'partidas', x: 0, y: 0,
    columnas: [
      columna('pedido_id', 'entero_grande', { pk: true, nulo: false }),
      columna('producto_id', 'entero', { pk: true, nulo: false }),
      columna('cantidad', 'entero', { nulo: false, defecto: '1' }),
      columna('precio', 'decimal', { precision: 12, escala: 2, nulo: false }),
    ],
  };
  const rel = (desde: typeof cat, col: number, hacia: typeof cat, alBorrar: Relacion['alBorrar']): Relacion => ({
    id: nuevoId('r'), desde: desde.id, columnas: [desde.columnas[col].id], hacia: hacia.id, referidas: [hacia.columnas[0].id], alBorrar, alActualizar: 'NO ACTION',
  });
  return acomodar({
    tablas: [cat, prod, cli, ped, par],
    relaciones: [rel(cat, 2, cat, 'SET NULL'), rel(prod, 5, cat, 'SET NULL'), rel(ped, 1, cli, 'RESTRICT'), rel(par, 0, ped, 'CASCADE'), rel(par, 1, prod, 'RESTRICT')],
    indices: [{ id: nuevoId('i'), tabla: ped.id, nombre: 'idx_pedidos_cliente_creado', columnas: [ped.columnas[1].id, ped.columnas[4].id], unico: false }],
  });
}
