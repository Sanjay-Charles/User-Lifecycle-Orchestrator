/**
 * Live MySQL Integration Test Suite
 * Runs ONLY when RUN_LIVE_DB_TESTS=true and a configured MySQL 8.0+ server + .env are present.
 * Verifies DB-level audit_logs immutability (grants + triggers), transaction rollback,
 * and idempotent Super Admin bootstrap against real MySQL.
 */
const runLive = process.env.RUN_LIVE_DB_TESTS === 'true';
const describeIfLive = runLive ? describe : describe.skip;

const { getPool, withTransaction, closePool } = require('../database/pool');
const { bootstrapAdmin } = require('../database/bootstrapAdmin');

describeIfLive('Live MySQL Integration & Immutability Verification', () => {
  afterAll(async () => {
    await closePool();
  });

  test('UPDATE and DELETE on audit_logs fail at the MySQL database level', async () => {
    const pool = getPool();
    const [insertRes] = await pool.execute(
      `INSERT INTO audit_logs (action, description, ip_address, status)
       VALUES ('LIVE_DB_TEST', 'Verify append-only enforcement', '127.0.0.1', 'SUCCESS')`
    );
    const logId = insertRes.insertId;

    await expect(
      pool.execute(`UPDATE audit_logs SET description = 'tampered' WHERE id = ?`, [logId])
    ).rejects.toThrow();

    await expect(
      pool.execute(`DELETE FROM audit_logs WHERE id = ?`, [logId])
    ).rejects.toThrow();
  });

  test('withTransaction rolls back all changes on error', async () => {
    const pool = getPool();
    const email = `rollback-${Date.now()}@ulo.local`;

    await expect(
      withTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO users (full_name, email, password_hash, department, designation, status)
           VALUES ('Rollback Test', ?, 'hash', 'IT', 'Tester', 'Pending')`,
          [email]
        );
        throw new Error('FORCED_ROLLBACK');
      })
    ).rejects.toThrow('FORCED_ROLLBACK');

    const [rows] = await pool.execute(`SELECT id FROM users WHERE email = ?`, [email]);
    expect(rows.length).toBe(0);
  });

  test('bootstrapAdmin is idempotent when Super Admin already exists', async () => {
    const first = await bootstrapAdmin();
    const second = await bootstrapAdmin();
    expect(second.created).toBe(false);
    expect(first).toBeDefined();
  });
});
