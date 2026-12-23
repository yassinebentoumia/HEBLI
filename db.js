// ============================================================
// HEBLI – PostgreSQL persistence adapter (Phase 1)
//
// Data is stored as individual records per collection instead of a
// local data.json file. The server still rebuilds the same /api/state
// snapshot so the existing Vite client keeps working unchanged.
//
// Requires: npm install pg
// Env: DATABASE_URL=postgresql://...?sslmode=require
// ============================================================

import pg from 'pg';

const { Pool } = pg;

// Same synced array keys used by src/utils/sync.ts.
export const COLLECTIONS = [
  'hebli_products',
  'hebli_orders',
  'hebli_staff',
  'hebli_payments',
  'hebli_inventory',
  'hebli_inventory_transactions',
  'hebli_audit_logs',
  'hebli_categories',
  'hebli_chat_messages',
  'hebli_tickets',
  'hebli_staff_sessions',
  'hebli_notifications',
  'hebli_suppliers',
  'hebli_invoices',
  'hebli_consumptions',
  'hebli_loyalty',
  'hebli_settings',
];

export const TOMBSTONE_KEY = 'hebli_tombstones';

/**
 * PostgreSQL persistence. Collections are normalized to one row per entity:
 *   hebli_records(collection, record_id, data JSONB, timestamps)
 * This avoids a giant ever-growing JSON file and leaves an easy path to fully
 * relational tables/API endpoints in Phase 2.
 */
export class PostgresStateStore {
  constructor(connectionString) {
    const local = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    // pg's current warning recommends explicit verify-full. Neon issues a valid
    // certificate, and this removes the noisy sslmode=require warning on Render.
    const normalizedUrl = local
      ? connectionString
      : connectionString.includes('sslmode=')
      ? connectionString.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full')
      : `${connectionString}${connectionString.includes('?') ? '&' : '?'}sslmode=verify-full`;

    this.pool = new Pool({
      connectionString: normalizedUrl,
      // Render Free + Neon pooled endpoint: small pool prevents connection bursts.
      max: 3,
      idleTimeoutMillis: 30_000,
      // Fail this individual attempt reasonably quickly. server.js retries in
      // background, so a sleeping Neon instance never crashes the Render app.
      connectionTimeoutMillis: 15_000,
      // Do NOT set query_timeout here: Neon can be waking from scale-to-zero.
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });
    // Never let an idle pooled-connection error crash the Node process.
    this.pool.on('error', (error) => console.error('PostgreSQL idle connection error:', error?.message || error));
  }

  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS hebli_records (
        collection TEXT NOT NULL,
        record_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (collection, record_id)
      );
      CREATE INDEX IF NOT EXISTS hebli_records_collection_idx
        ON hebli_records (collection, updated_at DESC);

      CREATE TABLE IF NOT EXISTS hebli_tombstones (
        collection TEXT NOT NULL,
        record_id TEXT NOT NULL,
        deleted_at BIGINT NOT NULL,
        PRIMARY KEY (collection, record_id)
      );
      CREATE INDEX IF NOT EXISTS hebli_tombstones_deleted_idx
        ON hebli_tombstones (deleted_at);

      CREATE TABLE IF NOT EXISTS hebli_meta (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async isEmpty() {
    const result = await this.pool.query('SELECT EXISTS (SELECT 1 FROM hebli_records LIMIT 1) AS exists');
    return !result.rows[0].exists;
  }

  // Database size used by Owner → Platform Stress.
  async getUsageBytes() {
    const result = await this.pool.query('SELECT pg_database_size(current_database())::bigint AS bytes');
    return Number(result.rows[0]?.bytes || 0);
  }

  // Rebuild the legacy state snapshot consumed by the existing client sync.
  async loadState() {
    const state = { _updatedAt: 0 };
    COLLECTIONS.forEach((key) => { state[key] = []; });
    state[TOMBSTONE_KEY] = [];

    const [records, tombstones, meta] = await Promise.all([
      this.pool.query('SELECT collection, data FROM hebli_records ORDER BY created_at ASC'),
      this.pool.query('SELECT collection, record_id, deleted_at FROM hebli_tombstones ORDER BY deleted_at ASC'),
      this.pool.query('SELECT key, value, EXTRACT(EPOCH FROM updated_at) * 1000 AS updated_ms FROM hebli_meta'),
    ]);

    const tombstoneList = tombstones.rows.map((t) => ({
      key: t.collection,
      id: t.record_id,
      deletedAt: Number(t.deleted_at),
    }));
    const deleted = new Map(tombstoneList.map((t) => [`${t.key}|${t.id}`, t.deletedAt]));
    for (const row of records.rows) {
      const tombTime = deleted.get(`${row.collection}|${row.data?.id}`);
      const itemTime = new Date(row.data?.updatedAt || row.data?.timestamp || row.data?.createdAt || 0).getTime();
      // Never resurrect deleted staff/products/chat/orders on restart.
      if (tombTime && tombTime >= itemTime) continue;
      if (!state[row.collection]) state[row.collection] = [];
      state[row.collection].push(row.data);
    }
    state[TOMBSTONE_KEY] = tombstoneList;

    for (const row of meta.rows) {
      state[row.key] = row.value;
      state._updatedAt = Math.max(state._updatedAt, Number(row.updated_ms || 0));
    }
    return state;
  }

  /** Save the canonical in-memory state in one transaction. */
  async saveState(state) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Save each collection as independent entity rows. This scales much better
      // than writing the entire café state into one JSON document.
      for (const collection of COLLECTIONS) {
        const items = Array.isArray(state[collection]) ? state[collection] : [];
        const ids = [];
        for (const item of items) {
          if (!item || typeof item !== 'object' || item.id === undefined || item.id === null) continue;
          const id = String(item.id);
          ids.push(id);
          await client.query(
            `INSERT INTO hebli_records (collection, record_id, data, created_at, updated_at)
             VALUES ($1, $2, $3::jsonb, NOW(), NOW())
             ON CONFLICT (collection, record_id)
             DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
            [collection, id, JSON.stringify(item)],
          );
        }
        // The canonical server snapshot is authoritative: remove records no longer
        // in this collection. Deletes remain auditable in hebli_tombstones.
        if (ids.length) {
          await client.query(
            'DELETE FROM hebli_records WHERE collection = $1 AND NOT (record_id = ANY($2::text[]))',
            [collection, ids],
          );
        } else {
          await client.query('DELETE FROM hebli_records WHERE collection = $1', [collection]);
        }
      }

      // Replace active tombstones and prune ones older than 30 days.
      await client.query('DELETE FROM hebli_tombstones');
      const tombstones = Array.isArray(state[TOMBSTONE_KEY]) ? state[TOMBSTONE_KEY] : [];
      for (const tomb of tombstones) {
        if (!tomb?.key || tomb.id === undefined || !tomb.deletedAt) continue;
        await client.query(
          `INSERT INTO hebli_tombstones (collection, record_id, deleted_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (collection, record_id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at`,
          [String(tomb.key), String(tomb.id), Number(tomb.deletedAt)],
        );
      }

      // Server-only metadata (Wi-Fi lock etc.), not client collection arrays.
      const metaKeys = Object.keys(state).filter(
        (key) => key !== '_updatedAt' && key !== TOMBSTONE_KEY && !COLLECTIONS.includes(key),
      );
      for (const key of metaKeys) {
        await client.query(
          `INSERT INTO hebli_meta (key, value, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [key, JSON.stringify(state[key])],
        );
      }
      await client.query(
        `INSERT INTO hebli_meta (key, value, updated_at)
         VALUES ('_updatedAt', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [JSON.stringify(state._updatedAt || Date.now())],
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Phase 2 fast path: persist only records changed by a REST mutation.
   * Unlike saveState(), this never rewrites all historical audit logs/products/
   * invoices on every order. This is what keeps checkout fast at real café scale.
   */
  async saveRecords(records, updatedAt, meta = {}) {
    // Neon Free may need a moment to wake. A transaction rollback makes this
    // retry safe — no duplicate records are committed by a failed attempt.
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this._saveRecords(records, updatedAt, meta);
      } catch (error) {
        lastError = error;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    throw lastError;
  }

  async _saveRecords(records, updatedAt, meta = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const record of records) {
        if (!record?.collection || !record?.data?.id) continue;
        await client.query(
          `INSERT INTO hebli_records (collection, record_id, data, created_at, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW(), NOW())
           ON CONFLICT (collection, record_id)
           DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
          [record.collection, String(record.data.id), JSON.stringify(record.data)],
        );
      }
      await client.query(
        `INSERT INTO hebli_meta (key, value, updated_at)
         VALUES ('_updatedAt', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [JSON.stringify(updatedAt)],
      );
      for (const [key, value] of Object.entries(meta)) {
        await client.query(
          `INSERT INTO hebli_meta (key, value, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [key, JSON.stringify(value)],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Incremental state sync for legacy /api/state traffic.
   * Applies only changed entity rows + explicit deletes/tombstones. This replaces
   * the former expensive saveState(state) on every device sync.
   */
  async saveChanges({ upserts = [], deletes = [], tombstones = [], updatedAt, meta = {} }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      for (const item of deletes) {
        if (!item?.collection || item.id === undefined) continue;
        await client.query(
          'DELETE FROM hebli_records WHERE collection = $1 AND record_id = $2',
          [item.collection, String(item.id)],
        );
      }

      for (const record of upserts) {
        if (!record?.collection || !record?.data?.id) continue;
        await client.query(
          `INSERT INTO hebli_records (collection, record_id, data, created_at, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW(), NOW())
           ON CONFLICT (collection, record_id)
           DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
          [record.collection, String(record.data.id), JSON.stringify(record.data)],
        );
      }

      for (const tomb of tombstones) {
        if (!tomb?.key || tomb.id === undefined || !tomb.deletedAt) continue;
        await client.query(
          `INSERT INTO hebli_tombstones (collection, record_id, deleted_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (collection, record_id)
           DO UPDATE SET deleted_at = EXCLUDED.deleted_at`,
          [String(tomb.key), String(tomb.id), Number(tomb.deletedAt)],
        );
      }
      // Prune old tombstones exactly like the client sync does.
      await client.query('DELETE FROM hebli_tombstones WHERE deleted_at < $1', [Date.now() - 30 * 24 * 60 * 60 * 1000]);

      await client.query(
        `INSERT INTO hebli_meta (key, value, updated_at)
         VALUES ('_updatedAt', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [JSON.stringify(updatedAt)],
      );
      for (const [key, value] of Object.entries(meta)) {
        await client.query(
          `INSERT INTO hebli_meta (key, value, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [key, JSON.stringify(value)],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}
