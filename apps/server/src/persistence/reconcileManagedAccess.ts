import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import ActiveThreadGroupIndex from "./Migrations/150_ActiveThreadGroupIndex.ts";
import DeletedThreadIndex from "./Migrations/174_DeletedThreadIndex.ts";

export const retireManagedAccess = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  // Retire broker-issued credentials before dropping the device approval checks. Paired clients
  // keep their exact remaining scopes, including when a grant was narrower than the default.
  for (const table of ["auth_sessions", "auth_pairing_links"]) {
    yield* sql`DELETE FROM ${sql(table)} WHERE subject = 'cloud-connect'`;
    yield* sql`
      UPDATE ${sql(table)} SET scopes = (
        SELECT json_group_array(value) FROM json_each(scopes)
        WHERE value NOT IN ('relay:read', 'relay:write', 'relay:configure')
      ) WHERE json_valid(scopes) AND scopes LIKE '%"relay:%'
    `;
  }
  yield* sql`DROP TABLE IF EXISTS auth_connect_devices`;
  yield* sql`DROP TABLE IF EXISTS scheduled_task_webhook_relay_deliveries`;
  yield* sql`ALTER TABLE auth_pairing_links DROP COLUMN requires_connect_approval`;
  yield* sql`ALTER TABLE auth_pairing_links DROP COLUMN requested_client_json`;
  yield* sql`ALTER TABLE auth_pairing_links DROP COLUMN connect_denied`;
});

// Keep the upstream migration numbers available for imported T3 Code profiles. The schema
// itself records whether the fork's cleanup ran, including after an interrupted upgrade.
export const reconcileManagedAccess = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const pending = sql<{ id: number }>`
    SELECT migration_id AS id FROM effect_sql_migrations
      WHERE migration_id IN (150, 174) AND name = 'RetireManagedAccess'
    UNION ALL SELECT 0 FROM sqlite_master WHERE type = 'table' AND name = 'auth_connect_devices'
  `;
  if ((yield* pending).length === 0) return;
  yield* sql.withTransaction(
    Effect.gen(function* () {
      for (const { id } of yield* pending) {
        if (id === 150) {
          yield* ActiveThreadGroupIndex;
          yield* sql`UPDATE effect_sql_migrations SET name = 'ActiveThreadGroupIndex' WHERE migration_id = 150`;
        } else if (id === 174) {
          yield* DeletedThreadIndex;
          yield* sql`UPDATE effect_sql_migrations SET name = 'DeletedThreadIndex' WHERE migration_id = 174`;
        } else {
          yield* retireManagedAccess;
        }
      }
    }),
  );
});
