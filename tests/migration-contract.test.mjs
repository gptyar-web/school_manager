import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migrationPath = new URL("../supabase/migrations/20261210120000_school_manager_identity_core.sql", import.meta.url);

test("identity migration is additive and does not contain destructive DDL", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /CREATE SCHEMA IF NOT EXISTS sm_private/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sm_get_my_context/i);
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE)\s+(TABLE|SCHEMA|FUNCTION|POLICY)/i);
});

test("legacy role import keeps KH2 administrator pending for explicit approval", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /WHEN 'admin' THEN 'manager'/i);
  assert.match(sql, /case when k\.role = 'admin' then 'pending'/i);
  assert.match(sql, /same_supabase_auth_uuid/i);
  assert.match(sql, /kh2_staff_profiles:deputy/i);
});
