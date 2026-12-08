import postgres, { type Sql, type TransactionSql } from "postgres";

export type Tx = TransactionSql;

/** Un solo grupo de conexiones por proceso (se conservan 10 min: abrir una conexión a la base remota cuesta ~1,6 s), aunque Next recargue los módulos en desarrollo. */
const shared = globalThis as unknown as { portalDb?: Sql };

function connect(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL: la base de datos del portal no está configurada (ver .env.example).");
  // prepare: false → compatible con PgBouncer en modo transacción.
  return postgres(url, { max: 10, idle_timeout: 600, max_lifetime: 3600, connect_timeout: 30, prepare: false, onnotice: () => undefined });
}

export const db = (): Sql => (shared.portalDb ??= connect());

/**
 * Corre `work` en una transacción situada en una organización y en una persona. La base de datos aplica el aislamiento
 * (RLS) y los permisos con esos dos datos; `set_config(..., true)` muere con la transacción, así que no se filtra entre
 * peticiones aunque la conexión se reutilice. Sin `userId` solo se pueden usar las tablas de la organización
 * (por ejemplo, emitir un enlace de restablecimiento).
 */
export async function withOrg<T>(orgId: string, userId: string | null, work: (tx: Tx) => Promise<T>): Promise<T> {
  const result = await db().begin(async (tx) => {
    // Sin esperar su respuesta: viaja junto a las primeras consultas de `work` (una ida y vuelta menos por petición).
    // Si fallara, la transacción se aborta y la siguiente consulta también falla.
    const placed = tx`select set_config('app.org_id', ${orgId}, true), set_config('app.user_id', ${userId ?? ""}, true)`.execute();
    placed.catch(() => undefined);
    const result = await work(tx);
    await placed;
    return result;
  });
  return result as T;
}

/** ¿Es un error de Postgres con ese código SQLSTATE (y, si se indica, de esa restricción)? */
export function isPgError(error: unknown, code: string, constraint?: string): boolean {
  const e = error as { code?: string; constraint_name?: string } | null;
  return e?.code === code && (constraint === undefined || e.constraint_name === constraint);
}
