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

async function setupInverterBatteryTables() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Conectado a Supabase PostgreSQL para configurar Inversores Must y Baterías LP1600.');

    // 1. Tabla de Sistemas Inversor Must + Banco de Baterías LP1600 LiFePO4
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.inverter_systems (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT 'MUST',
        inverter_model TEXT NOT NULL,
        inverter_capacity_kw NUMERIC NOT NULL DEFAULT 5.5,
        serial_number TEXT,
        battery_brand TEXT NOT NULL DEFAULT 'MUST',
        battery_model TEXT NOT NULL DEFAULT 'LP1600 LiFePO4 (LP16-48200 · 51.2V 200Ah)',
        system_voltage INTEGER NOT NULL DEFAULT 48,
        nominal_voltage_v NUMERIC NOT NULL DEFAULT 51.2,
        battery_count INTEGER NOT NULL DEFAULT 1,
        unit_capacity_ah NUMERIC NOT NULL DEFAULT 200,
        total_capacity_kwh NUMERIC NOT NULL DEFAULT 10.24,
        low_battery_threshold_pct NUMERIC NOT NULL DEFAULT 25,
        critical_battery_threshold_pct NUMERIC NOT NULL DEFAULT 15,
        rated_cycle_life INTEGER NOT NULL DEFAULT 6000,
        status TEXT NOT NULL DEFAULT 'online',
        current_soc_pct NUMERIC NOT NULL DEFAULT 100,
        current_voltage_v NUMERIC,
        current_cycles INTEGER,
        last_report_at TIMESTAMPTZ,
        company_id TEXT,
        company_name TEXT,
        department_id TEXT,
        department_name TEXT,
        location TEXT,
        custom_image_uri TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE public.inverter_systems ADD COLUMN IF NOT EXISTS rated_cycle_life INTEGER NOT NULL DEFAULT 6000;
      ALTER TABLE public.inverter_systems ADD COLUMN IF NOT EXISTS current_cycles INTEGER;
      CREATE INDEX IF NOT EXISTS idx_inverter_systems_company ON public.inverter_systems(company_id);
      CREATE INDEX IF NOT EXISTS idx_inverter_systems_status ON public.inverter_systems(status);
    `);
    console.log('Tabla public.inverter_systems lista.');

    // 2. Tabla de Reportes Diarios del Porcentaje de Baterías (SoC %) con captura de pantalla
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.battery_percentage_reports (
        id TEXT PRIMARY KEY,
        inverter_id TEXT NOT NULL REFERENCES public.inverter_systems(id) ON DELETE CASCADE,
        inverter_name TEXT,
        company_id TEXT,
        company_name TEXT,
        department_id TEXT,
        department_name TEXT,
        report_date TEXT NOT NULL,
        reported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        soc_pct NUMERIC NOT NULL,
        cycles_count INTEGER,
        voltage_v NUMERIC,
        charge_mode TEXT NOT NULL DEFAULT 'float_standby',
        load_pct NUMERIC,
        power_watts NUMERIC,
        temperature_c NUMERIC,
        module_readings JSONB DEFAULT '[]'::jsonb,
        evidence_image_url TEXT,
        reported_by_user_id TEXT,
        reported_by_name TEXT,
        reported_by_email TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE public.battery_percentage_reports ADD COLUMN IF NOT EXISTS cycles_count INTEGER;
      CREATE INDEX IF NOT EXISTS idx_battery_reports_inverter_date ON public.battery_percentage_reports(inverter_id, reported_at DESC);
      CREATE INDEX IF NOT EXISTS idx_battery_reports_date ON public.battery_percentage_reports(report_date DESC);
    `);
    console.log('Tabla public.battery_percentage_reports lista.');

    // 3. Habilitar RLS y políticas compatibles con el panel corporativo EDV
    const tables = ['inverter_systems', 'battery_percentage_reports'];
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
    console.log('Políticas RLS aplicadas en tablas de inversores y baterías.');

    // 4. Publicación Realtime en vivo
    for (const tbl of tables) {
      await client.query(`
        DO $$ BEGIN
          ALTER PUBLICATION supabase_realtime ADD TABLE public.${tbl};
        EXCEPTION WHEN duplicate_object THEN null;
        WHEN undefined_object THEN null;
        END $$;
      `);
    }
    console.log('Realtime habilitado para inverter_systems y battery_percentage_reports.');

    // 5. Bucket Storage público para capturas del inversor Must / BMS LP1600
    await client.query(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('battery-reports', 'battery-reports', true)
      ON CONFLICT (id) DO UPDATE SET public = true;
    `);
    await client.query(`
      DO $$ BEGIN
        DROP POLICY IF EXISTS "battery_reports_select" ON storage.objects;
        DROP POLICY IF EXISTS "battery_reports_insert" ON storage.objects;
        DROP POLICY IF EXISTS "battery_reports_update" ON storage.objects;
        DROP POLICY IF EXISTS "battery_reports_delete" ON storage.objects;

        CREATE POLICY "battery_reports_select" ON storage.objects FOR SELECT USING (bucket_id = 'battery-reports');
        CREATE POLICY "battery_reports_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'battery-reports');
        CREATE POLICY "battery_reports_update" ON storage.objects FOR UPDATE USING (bucket_id = 'battery-reports');
        CREATE POLICY "battery_reports_delete" ON storage.objects FOR DELETE USING (bucket_id = 'battery-reports');
      EXCEPTION WHEN OTHERS THEN null; END $$;
    `);
    console.log('Bucket battery-reports configurado.');
  } finally {
    await client.end();
  }
}

setupInverterBatteryTables().catch((err) => {
  console.error('Error configurando tablas de inversores y baterías:', err);
  process.exit(1);
});
