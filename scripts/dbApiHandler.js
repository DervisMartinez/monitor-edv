const fs = require('fs');
const os = require('os');
const path = require('path');
const { Pool, types } = require('pg');
const { CORS_HEADERS, sendJson, sendEmpty, readJsonBody } = require('./httpHelpers');

// Keep PostgreSQL DATE (OID 1082) as raw 'YYYY-MM-DD' string like PostgREST
types.setTypeParser(1082, (val) => val);

const SNAPSHOT_FILE = path.join(os.tmpdir(), 'edv-monitor-db-snapshot.json');

const TABLE_SCHEMAS = {
  generators: {
    pk: 'id',
    cols: new Set([
      'id', 'name', 'brand', 'model', 'capacity_kva', 'fuel_type', 'current_hours',
      'service_interval_hours', 'last_service_hours', 'location', 'serial_number',
      'status', 'created_at', 'company_id', 'company_name', 'department_id',
      'department_name', 'custom_image_uri',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['capacity_kva', 'current_hours', 'service_interval_hours', 'last_service_hours', 'created_at']),
    defaultOrder: 'created_at ASC',
  },
  horometer_logs: {
    pk: 'id',
    cols: new Set([
      'id', 'generator_id', 'user_id', 'user_email', 'hours', 'delta_hours', 'date', 'notes', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['hours', 'delta_hours', 'date', 'created_at']),
    defaultOrder: 'date DESC',
  },
  power_outages: {
    pk: 'id',
    cols: new Set([
      'id', 'generator_id', 'user_id', 'user_email', 'start_time', 'end_time',
      'duration_minutes', 'generator_started', 'notes', 'created_at',
      'started_by_name', 'ended_by_user_id', 'ended_by_name', 'ended_by_email',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['start_time', 'end_time', 'duration_minutes', 'created_at']),
    defaultOrder: 'start_time DESC',
  },
  generator_services: {
    pk: 'id',
    cols: new Set([
      'id', 'generator_id', 'user_id', 'user_email', 'service_type',
      'horometer', 'date', 'performed_by', 'notes', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['horometer', 'date', 'created_at']),
    defaultOrder: 'date DESC',
  },
  app_users: {
    pk: 'id',
    cols: new Set([
      'id', 'email', 'full_name', 'role', 'assigned_generator_id', 'created_at',
      'assigned_generator_name', 'company_id', 'company_name', 'department_id',
      'department_name', 'assigned_generator_ids', 'assigned_generator_names',
      'dni', 'phone', 'blood_type', 'license_grade', 'emergency_contact_name',
      'emergency_contact_phone', 'city',
    ]),
    jsonbCols: new Set(['assigned_generator_ids', 'assigned_generator_names']),
    nullableEmptyCols: new Set(['created_at']),
    defaultOrder: 'created_at DESC',
  },
  companies: {
    pk: 'id',
    cols: new Set(['id', 'name', 'description', 'image_url', 'company_type', 'created_at']),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['created_at']),
    defaultOrder: 'created_at ASC',
  },
  departments: {
    pk: 'id',
    cols: new Set(['id', 'company_id', 'name', 'description', 'image_url', 'created_at']),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['created_at']),
    defaultOrder: 'created_at ASC',
  },
  vehicles: {
    pk: 'id',
    cols: new Set([
      'id', 'name', 'brand', 'model', 'year', 'plate', 'vehicle_type', 'category',
      'current_odometer', 'status', 'company_id', 'company_name', 'department_id',
      'department_name', 'assigned_user_id', 'assigned_user_name', 'assigned_user_email',
      'driver_dni', 'driver_phone', 'driver_blood_type', 'driver_license_grade',
      'driver_emergency_contact', 'driver_emergency_phone', 'driver_city',
      'image_url', 'custom_image_uri', 'catalog_id', 'notes', 'is_from_agency', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['year', 'current_odometer', 'created_at']),
    defaultOrder: 'created_at DESC',
  },
  vehicle_services: {
    pk: 'id',
    cols: new Set([
      'id', 'vehicle_id', 'user_id', 'user_email', 'type', 'date',
      'odometer', 'cost_usd', 'liters', 'notes', 'performed_by', 'is_agency', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['odometer', 'cost_usd', 'liters', 'created_at']),
    defaultOrder: 'date DESC',
  },
  vehicle_odometer_logs: {
    pk: 'id',
    cols: new Set([
      'id', 'vehicle_id', 'user_id', 'user_email', 'odometer', 'delta_km', 'date', 'notes', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['odometer', 'delta_km', 'created_at']),
    defaultOrder: 'created_at DESC',
  },
  vehicle_documents: {
    pk: 'id',
    cols: new Set([
      'id', 'vehicle_id', 'user_id', 'driver_name', 'doc_category', 'title',
      'doc_number', 'issue_date', 'expiry_date', 'is_permanent', 'image_url', 'notes', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['created_at']),
    defaultOrder: 'created_at DESC',
  },
  inverter_systems: {
    pk: 'id',
    cols: new Set([
      'id', 'name', 'brand', 'inverter_model', 'inverter_capacity_kw', 'serial_number',
      'battery_brand', 'battery_model', 'system_voltage', 'nominal_voltage_v',
      'battery_count', 'unit_capacity_ah', 'total_capacity_kwh',
      'low_battery_threshold_pct', 'critical_battery_threshold_pct', 'status',
      'current_soc_pct', 'current_voltage_v', 'last_report_at', 'company_id',
      'company_name', 'department_id', 'department_name', 'location',
      'custom_image_uri', 'notes', 'created_at', 'rated_cycle_life', 'current_cycles',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set([
      'inverter_capacity_kw', 'system_voltage', 'nominal_voltage_v', 'battery_count',
      'unit_capacity_ah', 'total_capacity_kwh', 'low_battery_threshold_pct',
      'critical_battery_threshold_pct', 'current_soc_pct', 'current_voltage_v',
      'last_report_at', 'rated_cycle_life', 'current_cycles', 'created_at',
    ]),
    defaultOrder: 'created_at ASC',
  },
  battery_percentage_reports: {
    pk: 'id',
    cols: new Set([
      'id', 'inverter_id', 'inverter_name', 'company_id', 'company_name',
      'department_id', 'department_name', 'report_date', 'reported_at',
      'soc_pct', 'voltage_v', 'charge_mode', 'load_pct', 'power_watts',
      'temperature_c', 'module_readings', 'evidence_image_url',
      'reported_by_user_id', 'reported_by_name', 'reported_by_email',
      'notes', 'created_at', 'cycles_count',
    ]),
    jsonbCols: new Set(['module_readings']),
    nullableEmptyCols: new Set([
      'reported_at', 'soc_pct', 'voltage_v', 'load_pct', 'power_watts',
      'temperature_c', 'cycles_count', 'created_at',
    ]),
    defaultOrder: 'reported_at DESC',
  },
  radio_programs: {
    pk: 'id',
    cols: new Set([
      'id', 'company_id', 'company_name', 'department_id', 'department_name',
      'name', 'start_time', 'end_time', 'days_label', 'schedule_label',
      'host_name', 'station_name', 'is_active', 'created_at',
    ]),
    jsonbCols: new Set(),
    nullableEmptyCols: new Set(['created_at']),
    defaultOrder: 'start_time ASC, created_at ASC',
  },
  reception_entries: {
    pk: 'id',
    cols: new Set([
      'id', 'visit_category', 'visitor_full_name', 'visitor_dni', 'visitor_phone',
      'program_id', 'program_name', 'guest_count', 'program_guests',
      'visit_reason_detail', 'target_department_id', 'target_department_name',
      'host_person', 'entry_date', 'entry_at', 'exit_at', 'attendance_status',
      'attended', 'attended_at', 'attended_by', 'evidence_image_url',
      'recorded_by_user_id', 'recorded_by_name', 'recorded_by_email',
      'notes', 'created_at',
    ]),
    jsonbCols: new Set(['program_guests']),
    nullableEmptyCols: new Set([
      'guest_count', 'entry_at', 'exit_at', 'attended_at', 'created_at',
    ]),
    defaultOrder: 'entry_at DESC',
  },
};

const SYNC_TABLE_NAMES = Object.keys(TABLE_SCHEMAS);

let sharedPool = null;
let memorySnapshot = null;

function getDbPool() {
  if (sharedPool) return sharedPool;
  const connStr = (process.env.DATABASE_URL || '').trim();
  if (!connStr) return null;

  sharedPool = new Pool({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 8000,
    statement_timeout: 12000,
    query_timeout: 12000,
  });

  sharedPool.on('error', (err) => {
    console.warn('[EDV DB Pool] Idle connection error:', err?.message || err);
  });

  return sharedPool;
}

function saveSnapshotCache(tablesObj) {
  const snapshot = {
    syncedAt: new Date().toISOString(),
    tables: tablesObj,
  };
  memorySnapshot = snapshot;
  try {
    fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot), 'utf8');
  } catch {}
}

function loadSnapshotCache() {
  if (memorySnapshot) return memorySnapshot;
  try {
    if (fs.existsSync(SNAPSHOT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
      if (parsed && parsed.tables) {
        memorySnapshot = parsed;
        return parsed;
      }
    }
  } catch {}
  return null;
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function sanitizeColumnList(selectParam, schema) {
  const raw = String(selectParam || '*').trim();
  if (!raw || raw === '*') return '*';
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter((p) => schema.cols.has(p));
  if (parts.length === 0) return '*';
  return parts.map(quoteIdent).join(', ');
}

function buildOrderBy(orderParam, schema) {
  if (!orderParam) {
    return schema.defaultOrder ? `ORDER BY ${schema.defaultOrder}` : '';
  }
  const clauses = [];
  for (const chunk of String(orderParam).split(',')) {
    const tokens = chunk.trim().split('.');
    const col = tokens[0];
    if (!schema.cols.has(col)) continue;
    const dir = (tokens[1] || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    const nullsToken = (tokens[2] || '').toLowerCase();
    const nullsSql =
      nullsToken === 'nullsfirst'
        ? ' NULLS FIRST'
        : nullsToken === 'nullslast'
          ? ' NULLS LAST'
          : '';
    clauses.push(`${quoteIdent(col)} ${dir}${nullsSql}`);
  }
  return clauses.length > 0 ? `ORDER BY ${clauses.join(', ')}` : '';
}

function buildWhereClause(searchParams, schema, paramsStartIndex = 1) {
  const reserved = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
  const conditions = [];
  const values = [];
  let idx = paramsStartIndex;

  for (const [col, rawVal] of searchParams.entries()) {
    if (reserved.has(col)) continue;
    if (!schema.cols.has(col)) continue;

    const val = String(rawVal);
    const dotPos = val.indexOf('.');
    if (dotPos === -1) {
      conditions.push(`${quoteIdent(col)} = $${idx++}`);
      values.push(val);
      continue;
    }

    const op = val.slice(0, dotPos).toLowerCase();
    const operand = val.slice(dotPos + 1);
    const colSql = quoteIdent(col);

    if (op === 'eq') {
      conditions.push(`${colSql} = $${idx++}`);
      values.push(operand);
    } else if (op === 'neq') {
      conditions.push(`${colSql} <> $${idx++}`);
      values.push(operand);
    } else if (op === 'ilike') {
      conditions.push(`${colSql} ILIKE $${idx++}`);
      values.push(operand.replace(/\*/g, '%'));
    } else if (op === 'like') {
      conditions.push(`${colSql} LIKE $${idx++}`);
      values.push(operand.replace(/\*/g, '%'));
    } else if (op === 'gt') {
      conditions.push(`${colSql} > $${idx++}`);
      values.push(operand);
    } else if (op === 'gte') {
      conditions.push(`${colSql} >= $${idx++}`);
      values.push(operand);
    } else if (op === 'lt') {
      conditions.push(`${colSql} < $${idx++}`);
      values.push(operand);
    } else if (op === 'lte') {
      conditions.push(`${colSql} <= $${idx++}`);
      values.push(operand);
    } else if (op === 'is') {
      const lowered = operand.toLowerCase();
      if (lowered === 'null') conditions.push(`${colSql} IS NULL`);
      else if (lowered === 'true') conditions.push(`${colSql} IS TRUE`);
      else if (lowered === 'false') conditions.push(`${colSql} IS FALSE`);
    } else if (op === 'in') {
      const inner = operand.replace(/^\(/, '').replace(/\)$/, '');
      const items = inner
        ? inner.split(',').map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
        : [];
      if (items.length === 0) {
        conditions.push('FALSE');
      } else {
        conditions.push(`${colSql} = ANY($${idx++})`);
        values.push(items);
      }
    }
  }

  return {
    sql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIndex: idx,
    filterCount: conditions.length,
  };
}

function normalizeFieldValue(col, rawVal, schema) {
  if (rawVal === undefined) return { skip: true };
  if (schema.jsonbCols.has(col)) {
    const jsonVal = rawVal === null ? '[]' : typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
    return { skip: false, value: jsonVal, cast: '::jsonb' };
  }
  if (rawVal === '' && schema.nullableEmptyCols.has(col)) {
    return { skip: false, value: null, cast: '' };
  }
  return { skip: false, value: rawVal, cast: '' };
}

function wantsSingleObject(req) {
  const accept = String(req.headers?.accept || '').toLowerCase();
  return accept.includes('application/vnd.pgrst.object+json');
}

function wantsRepresentation(req) {
  const prefer = String(req.headers?.prefer || '').toLowerCase();
  return prefer.includes('return=representation');
}

function wantsMergeDuplicates(req) {
  const prefer = String(req.headers?.prefer || '').toLowerCase();
  return prefer.includes('resolution=merge-duplicates');
}

async function fetchAllTablesSingleQuery(pool) {
  const sqlParts = SYNC_TABLE_NAMES.map((tbl) => {
    const schema = TABLE_SCHEMAS[tbl];
    const orderSql = schema.defaultOrder ? `ORDER BY ${schema.defaultOrder}` : '';
    return `'${tbl}', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM public.${quoteIdent(tbl)} ${orderSql}) t), '[]'::json)`;
  });
  const fullSql = `SELECT json_build_object(${sqlParts.join(', ')}) AS payload`;
  const result = await pool.query(fullSql);
  return result.rows[0]?.payload || {};
}

let lastDbHealthyAt = 0;
let mutationSeq = {
  version: Date.now(),
  table: null,
  at: new Date().toISOString(),
};
const sseClients = new Set();

function bumpMutationVersion(table) {
  mutationSeq = {
    version: mutationSeq.version + 1,
    table: table || null,
    at: new Date().toISOString(),
  };
  const payload = `event: db_change\ndata: ${JSON.stringify(mutationSeq)}\n\n`;
  for (const clientRes of Array.from(sseClients)) {
    try {
      if (!clientRes.writableEnded && !clientRes.destroyed) {
        clientRes.write(payload);
      } else {
        sseClients.delete(clientRes);
      }
    } catch {
      sseClients.delete(clientRes);
    }
  }
}

function handleEventsStream(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    ...CORS_HEADERS,
  });
  res.write(`event: connected\ndata: ${JSON.stringify(mutationSeq)}\n\n`);
  sseClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      if (!res.writableEnded && !res.destroyed) {
        res.write(': ping\n\n');
      } else {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
}

async function handleHealth(res, searchParams) {
  const pool = getDbPool();
  const deepCheck = searchParams.get('deep') === '1';
  const started = Date.now();
  let dbConnected = Boolean(lastDbHealthyAt);
  let dbError = null;

  if (pool && deepCheck) {
    try {
      await pool.query('SELECT 1');
      dbConnected = true;
      lastDbHealthyAt = Date.now();
    } catch (err) {
      dbConnected = false;
      dbError = err?.message || 'Connection failed';
    }
  }

  const cached = loadSnapshotCache();
  sendJson(res, 200, {
    ok: Boolean(pool || cached),
    service: 'edv-postgres-bridge',
    dbConfigured: Boolean(pool),
    dbConnected,
    dbError,
    cacheAvailable: Boolean(cached),
    version: mutationSeq.version,
    latencyMs: Date.now() - started,
  });
}

async function handleBulkSync(res) {
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { ok: false, error: 'DATABASE_URL no configurada en el servidor.' });
    return;
  }

  try {
    const tables = await fetchAllTablesSingleQuery(pool);
    lastDbHealthyAt = Date.now();
    saveSnapshotCache(tables);
    sendJson(res, 200, {
      ok: true,
      source: 'postgresql',
      version: mutationSeq.version,
      syncedAt: new Date().toISOString(),
      tables,
    });
  } catch (err) {
    const cached = loadSnapshotCache();
    if (cached && cached.tables) {
      sendJson(res, 200, {
        ok: true,
        source: 'cache-fallback',
        syncedAt: cached.syncedAt,
        warning: err?.message || 'Usando caché local temporal',
        tables: cached.tables,
      });
      return;
    }
    sendJson(res, 503, {
      ok: false,
      code: 'EDV_DB_SYNC_ERROR',
      message: err?.message || 'Error consultando PostgreSQL.',
    });
  }
}

async function handleRestSelect(req, res, table, searchParams) {
  const schema = TABLE_SCHEMAS[table];
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { code: 'EDV_NO_DB', message: 'DATABASE_URL no configurada.' });
    return;
  }

  const selectCols = sanitizeColumnList(searchParams.get('select'), schema);
  const where = buildWhereClause(searchParams, schema, 1);
  const orderSql = buildOrderBy(searchParams.get('order'), schema);
  const limitRaw = searchParams.get('limit');
  const offsetRaw = searchParams.get('offset');
  const limitVal = limitRaw ? parseInt(limitRaw, 10) : null;
  const offsetVal = offsetRaw ? parseInt(offsetRaw, 10) : null;

  let sql = `SELECT ${selectCols} FROM public.${quoteIdent(table)} ${where.sql} ${orderSql}`;
  const params = [...where.values];
  if (Number.isFinite(limitVal) && limitVal >= 0) {
    sql += ` LIMIT $${params.length + 1}`;
    params.push(limitVal);
  }
  if (Number.isFinite(offsetVal) && offsetVal >= 0) {
    sql += ` OFFSET $${params.length + 1}`;
    params.push(offsetVal);
  }

  try {
    const result = await pool.query(sql, params);
    const rows = result.rows || [];
    if (wantsSingleObject(req)) {
      if (rows.length !== 1) {
        sendJson(res, 406, {
          code: 'PGRST116',
          details: `The result contains ${rows.length} rows`,
          hint: null,
          message: 'JSON object requested, multiple (or no) rows returned',
        });
        return;
      }
      sendJson(res, 200, rows[0]);
      return;
    }
    sendJson(res, 200, rows);
  } catch (err) {
    sendJson(res, 500, {
      code: err?.code || 'PG_SELECT_ERROR',
      message: err?.message || 'Error al consultar la tabla.',
      details: err?.detail || null,
    });
  }
}

async function handleRestInsert(req, res, table, searchParams) {
  const schema = TABLE_SCHEMAS[table];
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { code: 'EDV_NO_DB', message: 'DATABASE_URL no configurada.' });
    return;
  }

  const body = await readJsonBody(req);
  const rows = Array.isArray(body) ? body : [body];
  if (rows.length === 0) {
    sendEmpty(res, 201);
    return;
  }

  const isUpsert = wantsMergeDuplicates(req);
  const onConflictCol = schema.cols.has(searchParams.get('on_conflict') || '')
    ? searchParams.get('on_conflict')
    : schema.pk;

  const client = await pool.connect();
  const inserted = [];
  try {
    await client.query('BEGIN');
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const cols = [];
      const placeholders = [];
      const values = [];
      let pIdx = 1;

      for (const [key, rawVal] of Object.entries(row)) {
        if (!schema.cols.has(key)) continue;
        const norm = normalizeFieldValue(key, rawVal, schema);
        if (norm.skip) continue;
        cols.push(quoteIdent(key));
        placeholders.push(`$${pIdx++}${norm.cast}`);
        values.push(norm.value);
      }

      if (cols.length === 0) continue;

      let sql = `INSERT INTO public.${quoteIdent(table)} (${cols.join(', ')}) VALUES (${placeholders.join(', ')})`;
      if (isUpsert) {
        const updateSet = cols
          .filter((c) => c !== quoteIdent(onConflictCol))
          .map((c) => `${c} = EXCLUDED.${c}`);
        if (updateSet.length > 0) {
          sql += ` ON CONFLICT (${quoteIdent(onConflictCol)}) DO UPDATE SET ${updateSet.join(', ')}`;
        } else {
          sql += ` ON CONFLICT (${quoteIdent(onConflictCol)}) DO NOTHING`;
        }
      }
      sql += ' RETURNING *';

      const r = await client.query(sql, values);
      if (r.rows[0]) inserted.push(r.rows[0]);
    }
    await client.query('COMMIT');
    bumpMutationVersion(table);

    if (wantsRepresentation(req)) {
      if (wantsSingleObject(req)) {
        sendJson(res, 201, inserted[0] || null);
      } else {
        sendJson(res, 201, inserted);
      }
    } else {
      sendEmpty(res, 201);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    sendJson(res, 400, {
      code: err?.code || 'PG_INSERT_ERROR',
      message: err?.message || 'Error al insertar o actualizar registro.',
      details: err?.detail || null,
    });
  } finally {
    client.release();
  }
}

async function handleRestUpdate(req, res, table, searchParams) {
  const schema = TABLE_SCHEMAS[table];
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { code: 'EDV_NO_DB', message: 'DATABASE_URL no configurada.' });
    return;
  }

  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { message: 'El cuerpo de PATCH debe ser un objeto JSON.' });
    return;
  }

  const setClauses = [];
  const values = [];
  let pIdx = 1;

  for (const [key, rawVal] of Object.entries(body)) {
    if (!schema.cols.has(key)) continue;
    const norm = normalizeFieldValue(key, rawVal, schema);
    if (norm.skip) continue;
    setClauses.push(`${quoteIdent(key)} = $${pIdx++}${norm.cast}`);
    values.push(norm.value);
  }

  if (setClauses.length === 0) {
    sendEmpty(res, 204);
    return;
  }

  const where = buildWhereClause(searchParams, schema, pIdx);
  if (where.filterCount === 0) {
    sendJson(res, 400, { code: 'EDV_UNSAFE_PATCH', message: 'PATCH requiere al menos un filtro WHERE.' });
    return;
  }

  const sql = `UPDATE public.${quoteIdent(table)} SET ${setClauses.join(', ')} ${where.sql} RETURNING *`;
  try {
    const r = await pool.query(sql, [...values, ...where.values]);
    bumpMutationVersion(table);
    if (wantsRepresentation(req)) {
      sendJson(res, 200, wantsSingleObject(req) ? (r.rows[0] || null) : r.rows);
    } else {
      sendEmpty(res, 204);
    }
  } catch (err) {
    sendJson(res, 400, {
      code: err?.code || 'PG_UPDATE_ERROR',
      message: err?.message || 'Error al actualizar registro.',
      details: err?.detail || null,
    });
  }
}

async function handleRestDelete(req, res, table, searchParams) {
  const schema = TABLE_SCHEMAS[table];
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { code: 'EDV_NO_DB', message: 'DATABASE_URL no configurada.' });
    return;
  }

  const where = buildWhereClause(searchParams, schema, 1);
  if (where.filterCount === 0) {
    sendJson(res, 400, { code: 'EDV_UNSAFE_DELETE', message: 'DELETE requiere al menos un filtro WHERE.' });
    return;
  }

  const sql = `DELETE FROM public.${quoteIdent(table)} ${where.sql} RETURNING *`;
  try {
    const r = await pool.query(sql, where.values);
    bumpMutationVersion(table);
    if (wantsRepresentation(req)) {
      sendJson(res, 200, r.rows);
    } else {
      sendEmpty(res, 204);
    }
  } catch (err) {
    sendJson(res, 400, {
      code: err?.code || 'PG_DELETE_ERROR',
      message: err?.message || 'Error al eliminar registro.',
      details: err?.detail || null,
    });
  }
}

async function handleRpcCall(req, res, fnName) {
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { code: 'EDV_NO_DB', message: 'DATABASE_URL no configurada.' });
    return;
  }

  if (fnName !== 'admin_create_or_update_user') {
    sendJson(res, 404, { code: 'PGRST202', message: `Función RPC "${fnName}" no soportada en puente local.` });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const params = [
      body.p_email || '',
      body.p_password || '123456',
      body.p_full_name || '',
      body.p_role || 'operador',
      body.p_assigned_generator_id || null,
      body.p_assigned_generator_name || null,
      body.p_company_id || null,
      body.p_company_name || null,
      body.p_department_id || null,
      body.p_department_name || null,
    ];
    const r = await pool.query(
      'SELECT public.admin_create_or_update_user($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result',
      params
    );
    bumpMutationVersion('app_users');
    sendJson(res, 200, r.rows[0]?.result || { success: true });
  } catch (err) {
    sendJson(res, 400, {
      code: err?.code || 'PG_RPC_ERROR',
      message: err?.message || 'Error ejecutando RPC.',
      details: err?.detail || null,
    });
  }
}

async function handleAuthLoginVerify(req, res) {
  const pool = getDbPool();
  if (!pool) {
    sendJson(res, 503, { ok: false, error: 'DATABASE_URL no configurada.' });
    return;
  }
  try {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email) {
      sendJson(res, 400, { ok: false, error: 'Correo requerido.' });
      return;
    }

    const [userRes, authRes] = await Promise.all([
      pool.query('SELECT * FROM public.app_users WHERE lower(email) = $1 LIMIT 1', [email]),
      pool.query(
        'SELECT id, (encrypted_password = extensions.crypt($2, encrypted_password)) AS pw_match FROM auth.users WHERE lower(email) = $1 LIMIT 1',
        [email, password]
      ),
    ]);

    const appUser = userRes.rows[0] || null;
    const authRow = authRes.rows[0] || null;
    sendJson(res, 200, {
      ok: true,
      found: Boolean(appUser || authRow),
      valid: authRow ? Boolean(authRow.pw_match) : null,
      user: appUser,
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Error verificando credenciales en PostgreSQL.',
    });
  }
}

/**
 * Handles /api/db/* endpoints backed directly by PostgreSQL (DATABASE_URL).
 * Returns true if the request was handled, false otherwise.
 */
async function handleDbApiRequest(req, res) {
  const rawUrl = req.url || '/';
  const qIndex = rawUrl.indexOf('?');
  const urlPath = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  const searchParams = new URLSearchParams(qIndex === -1 ? '' : rawUrl.slice(qIndex + 1));

  if (!urlPath.startsWith('/api/db')) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...CORS_HEADERS });
    res.end();
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/db/health') {
    await handleHealth(res, searchParams);
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/db/version') {
    sendJson(res, 200, { ok: true, ...mutationSeq });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/db/events') {
    handleEventsStream(req, res);
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/db/auth/login') {
    await handleAuthLoginVerify(req, res);
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/db/sync') {
    await handleBulkSync(res);
    return true;
  }

  if (urlPath.startsWith('/api/db/rest/v1/rpc/') && req.method === 'POST') {
    const fnName = decodeURIComponent(urlPath.slice('/api/db/rest/v1/rpc/'.length)).replace(/\/+$/, '');
    await handleRpcCall(req, res, fnName);
    return true;
  }

  if (urlPath.startsWith('/api/db/rest/v1/')) {
    const table = decodeURIComponent(urlPath.slice('/api/db/rest/v1/'.length)).replace(/\/+$/, '');
    if (!TABLE_SCHEMAS[table]) {
      sendJson(res, 404, {
        code: 'PGRST205',
        message: `Could not find the table 'public.${table}' in the bridge schema`,
      });
      return true;
    }

    if (req.method === 'GET') {
      await handleRestSelect(req, res, table, searchParams);
      return true;
    }
    if (req.method === 'POST') {
      await handleRestInsert(req, res, table, searchParams);
      return true;
    }
    if (req.method === 'PATCH') {
      await handleRestUpdate(req, res, table, searchParams);
      return true;
    }
    if (req.method === 'DELETE') {
      await handleRestDelete(req, res, table, searchParams);
      return true;
    }
  }

  sendJson(res, 404, { ok: false, error: 'Ruta de base de datos no encontrada.' });
  return true;
}

module.exports = {
  handleDbApiRequest,
  getDbPool,
};
