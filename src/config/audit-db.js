const { pool, getDbStatus } = require('./db');

const VALID_ACTIONS = ['ADD', 'EDIT', 'DELETE', 'RESTORE'];
let nextAuditId = 1;
const inMemoryAuditLogs = [];

function isConnected() {
  return getDbStatus().status === 'connected';
}

function normalizeAction(action) {
  const upper = String(action || '').trim().toUpperCase();
  return VALID_ACTIONS.includes(upper) ? upper : 'EDIT';
}

async function recordAuditLog({
  tableName,
  action,
  recordKey = null,
  oldValues = null,
  newValues = null,
  actionBy = 'system'
} = {}) {
  const table = String(tableName || 'unknown').trim().toLowerCase();
  const normalizedAction = normalizeAction(action);
  const key = recordKey !== null && recordKey !== undefined ? String(recordKey) : null;
  const actor = String(actionBy || 'system').trim();
  const timestamp = new Date().toISOString();

  if (isConnected()) {
    try {
      const result = await pool.query(
        `INSERT INTO audit_log (table_name, action, record_key, old_values, new_values, action_by, action_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         RETURNING audit_id, table_name, action, record_key, old_values, new_values, action_by, action_at`,
        [
          table,
          normalizedAction,
          key,
          oldValues ? JSON.stringify(oldValues) : null,
          newValues ? JSON.stringify(newValues) : null,
          actor
        ]
      );
      return result.rows[0];
    } catch (error) {
      return null;
    }
  }

  const entry = {
    audit_id: nextAuditId++,
    table_name: table,
    action: normalizedAction,
    record_key: key,
    old_values: oldValues,
    new_values: newValues,
    action_by: actor,
    action_at: timestamp
  };
  inMemoryAuditLogs.unshift(entry);
  return entry;
}

async function listAuditLogs(filters = {}) {
  const tableName = String(filters.tableName || '').trim().toLowerCase();
  const action = String(filters.action || '').trim().toUpperCase();
  const search = String(filters.search || '').trim().toLowerCase();

  let rows;
  if (isConnected()) {
    const result = await pool.query(
      `SELECT audit_id, table_name, action, record_key, old_values, new_values, action_by, action_at
       FROM audit_log
       ORDER BY action_at DESC, audit_id DESC
       LIMIT 500`
    );
    rows = result.rows.map((r) => ({
      audit_id: Number(r.audit_id),
      table_name: r.table_name,
      action: r.action,
      record_key: r.record_key,
      old_values: r.old_values,
      new_values: r.new_values,
      action_by: r.action_by,
      action_at: r.action_at ? new Date(r.action_at).toISOString() : null
    }));
  } else {
    rows = [...inMemoryAuditLogs];
  }

  if (tableName && tableName !== 'all') {
    rows = rows.filter((r) => String(r.table_name || '').toLowerCase() === tableName);
  }
  if (action && action !== 'ALL') {
    rows = rows.filter((r) => String(r.action || '').toUpperCase() === action);
  }
  if (search) {
    rows = rows.filter((r) =>
      String(r.table_name || '').toLowerCase().includes(search)
      || String(r.record_key || '').toLowerCase().includes(search)
      || String(r.action_by || '').toLowerCase().includes(search)
      || JSON.stringify(r.old_values || '').toLowerCase().includes(search)
      || JSON.stringify(r.new_values || '').toLowerCase().includes(search)
    );
  }

  return rows;
}

module.exports = {
  VALID_ACTIONS,
  inMemoryAuditLogs,
  recordAuditLog,
  listAuditLogs
};
