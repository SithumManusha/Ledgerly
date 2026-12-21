import { Client } from "pg";
import dotenv from "dotenv";
dotenv.config();

// Keeps the Supabase project from auto-pausing (free plan pauses after
// 7 days without database activity).
//
// 1. Calls the live Vercel API route system.dbPing, which runs SELECT 1 on
//    Supabase using the DATABASE_URL already set in Vercel. This is the main
//    path and needs no GitHub secret.
// 2. If the DATABASE_URL repository secret is set, also queries Supabase
//    directly. GitHub runners are IPv4-only, so this must be the pooler URL
//    (…pooler.supabase.com), not the direct db.<ref>.supabase.co host.
//
// The job passes if at least one of the two reaches the database.

const APP_URL = (process.env.APP_URL || "https://ledgerly-nine-rust.vercel.app").replace(/\/+$/, "");
const DB_PING_URL = `${APP_URL}/api/trpc/system.dbPing`;
const connectionString = (process.env.DATABASE_URL || process.env.database_url || "").trim();

async function pingViaApi() {
  console.log("\n[1/2] Database ping through the live API:", DB_PING_URL);
  try {
    const response = await fetch(DB_PING_URL, {
      headers: { "User-Agent": "Ledgerly-KeepAlive/1.0" },
      signal: AbortSignal.timeout(45000),
    });
    const body = await response.json().catch(() => null);
    const data = body?.result?.data?.json ?? body?.result?.data;
    console.log(`  HTTP ${response.status}:`, JSON.stringify(data ?? body));
    if (response.ok && data?.db === "up") {
      console.log("  ✓ Supabase query ran through the API.");
      return true;
    }
    console.error("  ✗ API did not confirm a database query.");
  } catch (err) {
    console.error("  ✗ API ping failed:", err.message);
  }
  return false;
}

async function pingDirect() {
  console.log("\n[2/2] Direct database ping");
  if (!connectionString) {
    console.log("  - DATABASE_URL secret not set, skipped.");
    return false;
  }
  if (/@db\.[a-z0-9]+\.supabase\.co/i.test(connectionString)) {
    console.warn("  ! DATABASE_URL secret is the direct db.<ref>.supabase.co host (IPv6 only), which GitHub runners can't reach. Replace it with the Session pooler URL.");
  }
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 25000,
  });
  try {
    await client.connect();
    const res = await client.query("SELECT NOW() AS current_time, COUNT(*) AS user_count FROM users;");
    console.log("  ✓ Direct query OK:", res.rows[0]);
    return true;
  } catch (err) {
    console.error("  ✗ Direct ping failed:", err.message);
    return false;
  } finally {
    try {
      await client.end();
    } catch (_) {}
  }
}

const viaApi = await pingViaApi();
const direct = await pingDirect();

console.log("\n=========================================");
if (viaApi || direct) {
  console.log("Supabase activity registered (7-day pause timer reset).");
} else {
  console.error("Keep-alive failed: neither the API nor the direct connection reached Supabase.");
  process.exit(1);
}
