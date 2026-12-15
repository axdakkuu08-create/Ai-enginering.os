import postgres from "postgres";
import { ClerkKeyDiscoveryError, ClerkTokenVerifier } from "./clerk-auth.mjs";
import { createApiServer } from "./api-app.mjs";

const required = ["CLERK_ISSUER", "CLERK_AUDIENCE", "ALLOWED_ORIGINS", "DATABASE_URL"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);

function isAllowedOrigin(value) {
  try {
    const parsed = new URL(value);
    const secure = parsed.protocol === "https:";
    const local = parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    return (secure || local) && parsed.origin === value && !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
  } catch { return false; }
}

const allowedOrigins = process.env.ALLOWED_ORIGINS.split(",").map((value) => value.trim());
if (allowedOrigins.length === 0 || allowedOrigins.some((origin) => !isAllowedOrigin(origin))) {
  throw new Error("ALLOWED_ORIGINS must contain exact HTTPS origins (HTTP localhost is allowed for development)");
}
const verifier = new ClerkTokenVerifier({
  issuer: process.env.CLERK_ISSUER,
  audience: process.env.CLERK_AUDIENCE,
  authorizedParties: allowedOrigins,
});
const sql = postgres(process.env.DATABASE_URL, { max: 5, idle_timeout: 20, connect_timeout: 10, ssl: "require", prepare: false });
const server = createApiServer({ verifier, sql, allowedOrigins });
const port = Number(process.env.PORT || 3000);

verifier.loadKeys().then(async () => {
  await sql`SELECT 1`;
  server.listen(port, "0.0.0.0");
  console.log(JSON.stringify({ event: "clerk_jwks_ready", issuer: process.env.CLERK_ISSUER, audience: process.env.CLERK_AUDIENCE }));
  console.log(JSON.stringify({ event: "neon_database_ready", database: "ai_engineering_os", environment: "staging" }));
}).catch((error) => {
  console.error(JSON.stringify({ event: "startup_dependency_unavailable", name: error?.name || "Error" }));
  process.exit(1);
});

async function shutdown() {
  server.close(async () => { await sql.end({ timeout: 5 }); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
