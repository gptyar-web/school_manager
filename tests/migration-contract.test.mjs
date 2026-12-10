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

test("school manager write guards validate class membership before legacy writes", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261210130000_school_manager_write_guards.sql", import.meta.url), "utf8");
  assert.match(sql, /create or replace function public\.sm_save_score/i);
  assert.match(sql, /create or replace function public\.sm_save_attendance/i);
  assert.match(sql, /STUDENT_NOT_IN_CLASS/i);
  assert.match(sql, /public\.class_students/i);
  assert.match(sql, /grant execute .* to authenticated/is);
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE)\s+(TABLE|SCHEMA|FUNCTION|POLICY)/i);
});

test("behavior writes use a server-side class-membership guard", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261210130000_school_manager_write_guards.sql", import.meta.url), "utf8");
  assert.match(sql, /create or replace function public\.sm_record_behavior_event/i);
  assert.match(sql, /STUDENT_NOT_IN_CLASS/i);
  assert.match(sql, /behavior_categories bc/i);
  assert.match(sql, /recorded_by\s*\)\s*values/i);
});

test("role-review migration restricts approval to AAL2 managers and writes an audit event", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261210140000_school_manager_role_review.sql", import.meta.url), "utf8");
  assert.match(sql, /public\.assert_manager_session/i);
  assert.match(sql, /public\.is_manager\(\)/i);
  assert.match(sql, /identity_links/i);
  assert.match(sql, /kh2_people kp/i);
  assert.match(sql, /kp\.role = 'admin'/i);
  assert.match(sql, /insert into sm_private\.audit_events/i);
  assert.match(sql, /status = 'pending'/i);
});
