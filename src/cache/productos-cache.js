import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const FUENTE_EL_GRANATE = 'distribuidora_el_granate';
export const VIGENCIA_CACHE_MS = 24 * 60 * 60 * 1000;

function convertirFila(fila) {
  if (!fila) return null;

  return {
    consultaID: fila.consultaID,
    consulta: fila.consulta,
    fuente: fila.fuente,
    url_consultada: fila.url_consultada,
    consultado_en: fila.consultado_en,
    producto: fila.consultado_en && fila.producto_id ? {
      id: fila.producto_id,
      nombre: fila.producto_nombre,
      precio: fila.precio,
      moneda: fila.moneda,
      url: fila.producto_url,
    } : null,
    error_actualizacion: fila.error_actualizacion ? JSON.parse(fila.error_actualizacion) : null,
  };
}

export function esRegistroVigente(registro, ahora = new Date()) {
  if (!registro?.consultado_en || !registro.producto) return false;
  const fechaConsulta = new Date(registro.consultado_en).getTime();
  const antiguedad = ahora.getTime() - fechaConsulta;
  return Number.isFinite(fechaConsulta) && antiguedad >= 0 && antiguedad <= VIGENCIA_CACHE_MS;
}

export class ProductosCacheSqlite {
  constructor({ ruta = process.env.SQLITE_PATH ?? 'data/precios.sqlite', database } = {}) {
    if (database) {
      this.database = database;
    } else {
      if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true });
      this.database = new Database(ruta);
    }

    this.database.pragma('journal_mode = WAL');
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS cache_consultas (
        consultaID INTEGER PRIMARY KEY AUTOINCREMENT,
        consulta TEXT NOT NULL UNIQUE,
        fuente TEXT NOT NULL,
        url_consultada TEXT NOT NULL,
        consultado_en TEXT,
        producto_id TEXT,
        producto_nombre TEXT,
        precio REAL,
        moneda TEXT,
        producto_url TEXT,
        error_actualizacion TEXT
      )
    `);

    const tieneConsultaID = this.database.prepare(
      "SELECT 1 FROM pragma_table_info('cache_consultas') WHERE name = 'consultaID'",
    ).get();
    if (!tieneConsultaID) {
      this.database.exec(`
        BEGIN;
        CREATE TABLE cache_consultas_nueva (
          consultaID INTEGER PRIMARY KEY AUTOINCREMENT,
          consulta TEXT NOT NULL UNIQUE,
          fuente TEXT NOT NULL,
          url_consultada TEXT NOT NULL,
          consultado_en TEXT,
          producto_id TEXT,
          producto_nombre TEXT,
          precio REAL,
          moneda TEXT,
          producto_url TEXT,
          error_actualizacion TEXT
        );
        INSERT INTO cache_consultas_nueva (
          consulta, fuente, url_consultada, consultado_en, producto_id,
          producto_nombre, precio, moneda, producto_url, error_actualizacion
        )
        SELECT consulta, fuente, url_consultada, consultado_en, producto_id,
          producto_nombre, precio, moneda, producto_url, error_actualizacion
        FROM cache_consultas;
        DROP TABLE cache_consultas;
        ALTER TABLE cache_consultas_nueva RENAME TO cache_consultas;
        COMMIT;
      `);
    }

    const tablaAnterior = this.database.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'cache_productos'",
    ).get();
    if (tablaAnterior) {
      this.database.exec(`
        INSERT OR IGNORE INTO cache_consultas (
          consulta, fuente, url_consultada, consultado_en, producto_id,
          producto_nombre, precio, moneda, producto_url, error_actualizacion
        )
        SELECT consulta, fuente, url_consultada, consultado_en, producto_id,
          producto_nombre, precio, moneda, producto_url, error_actualizacion
        FROM cache_productos
      `);
    }

    this.buscarStatement = this.database.prepare(
      'SELECT * FROM cache_consultas WHERE fuente = ? AND producto_id = ?',
    );
    this.buscarPorConsultaStatement = this.database.prepare(
      'SELECT * FROM cache_consultas WHERE consulta = ?',
    );
    this.listarStatement = this.database.prepare(
      'SELECT * FROM cache_consultas ORDER BY consultado_en DESC, consulta ASC',
    );
    this.guardarExitoStatement = this.database.prepare(`
      INSERT INTO cache_consultas (
        consulta, fuente, url_consultada, consultado_en, producto_id,
        producto_nombre, precio, moneda, producto_url, error_actualizacion
      ) VALUES (
        @consulta, @fuente, @url_consultada, @consultado_en, @producto_id,
        @producto_nombre, @precio, @moneda, @producto_url, NULL
      )
      ON CONFLICT(consulta) DO UPDATE SET
        fuente = excluded.fuente,
        url_consultada = excluded.url_consultada,
        consultado_en = excluded.consultado_en,
        producto_id = excluded.producto_id,
        producto_nombre = excluded.producto_nombre,
        precio = excluded.precio,
        moneda = excluded.moneda,
        producto_url = excluded.producto_url,
        error_actualizacion = NULL
    `);
    this.guardarErrorStatement = this.database.prepare(`
      INSERT INTO cache_consultas (
        consulta, fuente, producto_id, url_consultada, error_actualizacion
      ) VALUES (@consulta, @fuente, @producto_id, @url_consultada, @error_actualizacion)
      ON CONFLICT(consulta) DO UPDATE SET
        fuente = excluded.fuente,
        url_consultada = excluded.url_consultada,
        error_actualizacion = excluded.error_actualizacion
    `);
    this.guardarConsultaPendienteStatement = this.database.prepare(`
      INSERT INTO cache_consultas (
        consulta, fuente, url_consultada, consultado_en, producto_id,
        producto_nombre, precio, moneda, producto_url, error_actualizacion
      ) VALUES (
        @consulta, @fuente, @url_consultada, @consultado_en, NULL,
        NULL, NULL, NULL, NULL, NULL
      )
      ON CONFLICT(consulta) DO UPDATE SET
        fuente = excluded.fuente,
        url_consultada = excluded.url_consultada,
        consultado_en = excluded.consultado_en,
        producto_id = NULL,
        producto_nombre = NULL,
        precio = NULL,
        moneda = NULL,
        producto_url = NULL,
        error_actualizacion = NULL
    `);
  }

  obtener(fuente, productoId) {
    return convertirFila(this.buscarStatement.get(fuente, productoId));
  }

  obtenerPorConsulta(consulta) {
    return convertirFila(this.buscarPorConsultaStatement.get(consulta));
  }

  listarConsultas() {
    return this.listarStatement.all().map(convertirFila);
  }

  guardarExito(resultado) {
    this.guardarExitoStatement.run({
      fuente: resultado.fuente,
      producto_id: resultado.producto.id,
      consulta: resultado.consulta,
      url_consultada: resultado.url_consultada,
      consultado_en: resultado.consultado_en,
      producto_nombre: resultado.producto.nombre,
      precio: resultado.producto.precio,
      moneda: resultado.producto.moneda,
      producto_url: resultado.producto.url,
    });
    return this.obtenerPorConsulta(resultado.consulta);
  }

  guardarError({ fuente, producto, error, ocurridoEn }) {
    const errorActualizacion = {
      ocurrido_en: ocurridoEn,
      mensaje: error.message,
      ...(error.status ? { status: error.status } : {}),
    };
    this.guardarErrorStatement.run({
      fuente,
      producto_id: producto.id,
      consulta: producto.nombre,
      url_consultada: producto.url,
      error_actualizacion: JSON.stringify(errorActualizacion),
    });
    return this.obtenerPorConsulta(producto.nombre);
  }

  guardarConsultaPendiente(consulta) {
    this.guardarConsultaPendienteStatement.run(consulta);
    return this.obtenerPorConsulta(consulta.consulta);
  }

  cerrar() {
    this.database.close();
  }
}
