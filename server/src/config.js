// All deployment differences live in environment variables.

function int(value, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env = process.env) {
  const dataDir = env.URD_DATA_DIR || './data';
  return {
    port: int(env.PORT, 8787),
    dataDir,
    // file (default, local JSON file) | postgres | memory (tests, lost on exit)
    db: env.URD_DB || (env.DATABASE_URL ? 'postgres' : 'file'),
    databaseUrl: env.DATABASE_URL || '',
    // set URD_PG_SSL=disable for a local Postgres without TLS
    pgSsl: env.URD_PG_SSL || 'auto',
    // local (default, files on disk) | supabase | memory (tests)
    storage: env.URD_STORAGE || (env.SUPABASE_URL ? 'supabase' : 'local'),
    storageDir: env.URD_STORAGE_DIR || `${dataDir}/images`,
    supabaseUrl: (env.SUPABASE_URL || '').replace(/\/+$/, ''),
    supabaseServiceKey: env.SUPABASE_SERVICE_KEY || '',
    supabaseBucket: env.SUPABASE_BUCKET || 'snapshots',
    // Comma separated origins, or * . Auth is by bearer key (no cookies), so * is safe.
    corsOrigin: env.URD_CORS_ORIGIN || '*',
    maxBodyBytes: int(env.URD_MAX_BODY_BYTES, 25 * 1024 * 1024),
    // Pixel diff defaults (same meaning as the extension)
    diffThreshold: Number(env.URD_DIFF_THRESHOLD ?? 0.1),
    regressionPercent: Number(env.URD_REGRESSION_PERCENT ?? 0.2)
  };
}
