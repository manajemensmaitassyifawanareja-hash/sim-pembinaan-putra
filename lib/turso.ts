import { createClient, type Client } from "@libsql/client";

let clientInstance: Client | null = null;

export function getDb(): Client {
  if (!clientInstance) {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url) {
      throw new Error(
        "TURSO_DATABASE_URL belum diatur di .env.local atau Environment Variables Vercel."
      );
    }
    clientInstance = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return clientInstance;
}
