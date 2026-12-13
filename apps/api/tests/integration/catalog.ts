import { expect } from "vitest";
import { transaction } from "./fixtures";
export async function columns(table: string, fields: Record<string, string>) {
  await transaction(async (c) => {
    const result = await c.query(
      `SELECT column_name,udt_name || CASE WHEN is_nullable='YES' THEN '?' ELSE '' END AS type
FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`,
      [table],
    );
    expect(
      Object.fromEntries(result.rows.map((r) => [r.column_name, r.type])),
    ).toEqual({ id: "uuid", updatedAt: "timestamptz", ...fields });
    const keys = await c.query(
      "SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid=to_regclass($1) AND contype='p'",
      [table],
    );
    expect(keys.rows).toEqual([{ definition: "PRIMARY KEY (id)" }]);
  });
}
