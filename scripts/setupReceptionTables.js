const path = require('path');
const { Client } = require('pg');

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(path.join(__dirname, '../.env'));
  } catch {}
} else {
  try {
    require('dotenv').config({ path: path.join(__dirname, '../.env') });
  } catch {}
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('ERROR: DATABASE_URL no encontrada en .env');
  process.exit(1);
}

const MOCK_PROGRAM_IDS = [
  'prog-noticiero-america',
  'prog-habla-el-valle',
  'prog-contacto-comunidad',
  'prog-tarde-informativa',
];

async function setupReceptionTables() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Conectado a Supabase PostgreSQL para actualizar Recepción y Parrilla Radial por Empresa.');

    // 1. Extender tabla public.companies para catalogar emisoras de radio vs empresa general
    await client.query(`
      ALTER TABLE public.companies
        ADD COLUMN IF NOT EXISTS company_type TEXT NOT NULL DEFAULT 'general';
    `);
    await client.query(`
      UPDATE public.companies
      SET company_type = 'radio'
      WHERE lower(name) LIKE '%radio%'
        AND (company_type IS NULL OR company_type = 'general');
    `);

    // 2. Tabla de Programas de Radio / Parrilla vinculada a Empresa y Departamento
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.radio_programs (
        id TEXT PRIMARY KEY,
        company_id TEXT,
        company_name TEXT,
        department_id TEXT,
        department_name TEXT,
        name TEXT NOT NULL,
        start_time TEXT,
        end_time TEXT,
        days_label TEXT,
        schedule_label TEXT,
        host_name TEXT,
        station_name TEXT,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `);
    await client.query(`
      ALTER TABLE public.radio_programs
        ADD COLUMN IF NOT EXISTS company_id TEXT,
        ADD COLUMN IF NOT EXISTS company_name TEXT,
        ADD COLUMN IF NOT EXISTS department_id TEXT,
        ADD COLUMN IF NOT EXISTS department_name TEXT,
        ADD COLUMN IF NOT EXISTS start_time TEXT,
        ADD COLUMN IF NOT EXISTS end_time TEXT,
        ADD COLUMN IF NOT EXISTS days_label TEXT;
    `);

    // Depurar los 4 programas ficticios sembrados inicialmente para no mostrar programación inventada
    await client.query(
      `DELETE FROM public.radio_programs WHERE id = ANY($1::text[])`,
      [MOCK_PROGRAM_IDS]
    );

    // 3. Tabla de Registro de Asistencia, Invitados y Visitantes Externos (Recepción)
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.reception_entries (
        id TEXT PRIMARY KEY,
        visit_category TEXT NOT NULL DEFAULT 'visita_general',
        visitor_full_name TEXT NOT NULL,
        visitor_dni TEXT,
        visitor_phone TEXT,
        program_id TEXT,
        program_name TEXT,
        guest_count INTEGER NOT NULL DEFAULT 1,
        program_guests JSONB DEFAULT '[]'::jsonb,
        visit_reason_detail TEXT,
        target_department_id TEXT,
        target_department_name TEXT,
        host_person TEXT,
        entry_date TEXT NOT NULL,
        entry_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        exit_at TIMESTAMPTZ,
        attendance_status TEXT NOT NULL DEFAULT 'en_espera',
        attended BOOLEAN NOT NULL DEFAULT false,
        attended_at TIMESTAMPTZ,
        attended_by TEXT,
        evidence_image_url TEXT,
        recorded_by_user_id TEXT,
        recorded_by_name TEXT,
        recorded_by_email TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `);

    // 4. Índices para consultas rápidas de bitácora, parrilla y estadísticas
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_radio_programs_company_dept
        ON public.radio_programs (company_id, department_id);
      CREATE INDEX IF NOT EXISTS idx_reception_entries_entry_date
        ON public.reception_entries (entry_date DESC);
      CREATE INDEX IF NOT EXISTS idx_reception_entries_entry_at
        ON public.reception_entries (entry_at DESC);
      CREATE INDEX IF NOT EXISTS idx_reception_entries_category
        ON public.reception_entries (visit_category);
      CREATE INDEX IF NOT EXISTS idx_reception_entries_status
        ON public.reception_entries (attendance_status);
      CREATE INDEX IF NOT EXISTS idx_reception_entries_program
        ON public.reception_entries (program_id);
    `);

    // 5. Verificar restricciones en public.app_users.role por compatibilidad con rol 'recepcion'
    const roleCheckRes = await client.query(`
      SELECT conname, pg_get_constraintdef(c.oid) AS def
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      JOIN pg_namespace n ON t.relnamespace = n.oid
      WHERE n.nspname = 'public' AND t.relname = 'app_users' AND c.contype = 'c'
    `);
    for (const row of roleCheckRes.rows) {
      if (String(row.def || '').includes('role') && !String(row.def || '').includes('recepcion')) {
        await client.query(`ALTER TABLE public.app_users DROP CONSTRAINT IF EXISTS "${row.conname}"`);
        console.log(`Eliminada restricción antigua en app_users.role (${row.conname}).`);
      }
    }

    // 6. Habilitar RLS con políticas operativas
    const tables = ['radio_programs', 'reception_entries'];
    for (const tbl of tables) {
      await client.query(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
      await client.query(`DROP POLICY IF EXISTS "Permitir todo ${tbl}" ON public.${tbl};`);
      await client.query(`
        CREATE POLICY "Permitir todo ${tbl}"
          ON public.${tbl}
          FOR ALL
          USING (true)
          WITH CHECK (true);
      `);
    }

    // 7. Publicación Realtime
    for (const tbl of tables) {
      await client.query(`
        DO $$ BEGIN
          ALTER PUBLICATION supabase_realtime ADD TABLE public.${tbl};
        EXCEPTION WHEN duplicate_object THEN null;
        WHEN undefined_object THEN null;
        END $$;
      `);
    }

    // 8. Bucket Storage público para recepción
    await client.query(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('reception-docs', 'reception-docs', true)
      ON CONFLICT (id) DO UPDATE SET public = true;
    `);
    await client.query(`
      DO $$ BEGIN
        DROP POLICY IF EXISTS "reception_docs_select" ON storage.objects;
        DROP POLICY IF EXISTS "reception_docs_insert" ON storage.objects;
        DROP POLICY IF EXISTS "reception_docs_update" ON storage.objects;
        DROP POLICY IF EXISTS "reception_docs_delete" ON storage.objects;

        CREATE POLICY "reception_docs_select" ON storage.objects FOR SELECT USING (bucket_id = 'reception-docs');
        CREATE POLICY "reception_docs_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'reception-docs');
        CREATE POLICY "reception_docs_update" ON storage.objects FOR UPDATE USING (bucket_id = 'reception-docs');
        CREATE POLICY "reception_docs_delete" ON storage.objects FOR DELETE USING (bucket_id = 'reception-docs');
      EXCEPTION WHEN OTHERS THEN null; END $$;
    `);
    console.log('Esquema de Parrilla Radial, Companies y Recepción actualizado.');
  } finally {
    await client.end();
  }
}

setupReceptionTables().catch((err) => {
  console.error('Error configurando tablas de recepción:', err);
  process.exit(1);
});
