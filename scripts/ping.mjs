import { Client } from "pg";
import dotenv from "dotenv";
dotenv.config();

// The connection string comes only from the environment (GitHub secret
// DATABASE_URL). GitHub Actions runners are IPv4-only, so use the Supabase
// pooler URL (…pooler.supabase.com), not the direct db.<ref>.supabase.co host.
const connectionString = (process.env.DATABASE_URL || process.env.database_url || "").trim();

if (!connectionString) {
  console.error("DATABASE_URL is not set. Add the Supabase pooler URL as the DATABASE_URL repository secret.");
  process.exit(1);
}

const RENDER_APP_URL = process.env.APP_URL || "https://ledgerly-nine-rust.vercel.app";

async function ping() {
  console.log("=========================================");
  console.log("  Ledgerly Cloud Keep-Alive & Health Ping");
  console.log("=========================================");

  let hasError = false;

  // 1. Ping Supabase PostgreSQL via IPv4
  console.log("\n[1/2] Connecting to Supabase via IPv4 Pooler...");
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 25000,
  });

  try {
    await client.connect();
    const res = await client.query("SELECT NOW() as current_time, COUNT(*) as user_count FROM users;");
    console.log("  ✓ Database Active! Query result:", res.rows[0]);
    await client.query("SELECT 1;");
    console.log("  ✓ Supabase activity successfully registered (7-day pause timer reset).");
  } catch (err) {
    console.error("  ✗ Database ping failed:", err.message);
    hasError = true;
  } finally {
    try {
      await client.end();
    } catch (_) {}
  }

  // 2. Ping Render Live Site
  console.log("\n[2/2] Pinging Render Live App:", RENDER_APP_URL);
  try {
    const response = await fetch(RENDER_APP_URL, {
      method: "GET",
      headers: { "User-Agent": "Ledgerly-HealthCheck-Bot/1.0" },
      signal: AbortSignal.timeout(35000),
    });
    console.log(`  ✓ Render Live App responded with HTTP status: ${response.status}`);
  } catch (err) {
    console.warn("  ! Render app ping notice (Render may be cold starting):", err.message);
  }

  console.log("\n=========================================");
  if (hasError) {
    console.error("Keep-Alive health check failed!");
    process.exit(1);
  } else {
    console.log("ALL SYSTEMS OPERATIONAL & KEPT ALIVE SUCCESSFULLY!");
  }
}

ping();
