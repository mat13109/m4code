import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import ActiveThreadGroupIndex from "./150_ActiveThreadGroupIndex.ts";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const [legacy] = yield* sql`
    SELECT 1 FROM effect_sql_migrations WHERE migration_id = 150 AND name = 'RetireManagedAccess'
  `;
  if (legacy) {
    yield* ActiveThreadGroupIndex;
    yield* sql`UPDATE effect_sql_migrations SET name = 'ActiveThreadGroupIndex' WHERE migration_id = 150`;
    return;
  }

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
