import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

type PgPool = {
  query: <T extends Record<string, unknown>>(
    sql: string,
    values?: unknown[],
  ) => Promise<{ rows: T[] }>;
  end: () => Promise<void>;
};

const rootDir = resolve(import.meta.dirname, "../..");
const apiEntry = resolve(rootDir, "apps/api/dist/index.js");
const webDistIndex = resolve(rootDir, "apps/web/dist/index.html");
const envTestPath = resolve(rootDir, "apps/api/.env.test");

const dbRequire = createRequire(resolve(rootDir, "packages/db/package.json"));
const apiRequire = createRequire(resolve(rootDir, "apps/api/package.json"));
const webRequire = createRequire(resolve(rootDir, "apps/web/package.json"));

const { Pool } = dbRequire("pg") as {
  Pool: new (config: { connectionString: string }) => PgPool;
};
const bcrypt = apiRequire("bcrypt") as {
  hash: (value: string, rounds: number) => Promise<string>;
};
const dotenv = apiRequire("dotenv") as {
  parse: (input: string) => Record<string, string>;
};
const viteBin = resolve(
  webRequire.resolve("vite/package.json"),
  "../bin/vite.js",
);

const apiUrl = "http://localhost:8000";
const webUrl = "http://localhost:5173";

async function waitForHttpReady(
  url: string,
  expectedStatus: number,
  proc: ChildProcess,
  label: string,
) {
  const deadline = Date.now() + 20_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`${label} exited early with code ${proc.exitCode}`);
    }
    try {
      const response = await fetch(url);
      if (response.status === expectedStatus) return;
      lastError = new Error(`Unexpected status ${response.status} from ${url}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(
    `${label} did not become ready at ${url}: ${String(lastError)}`,
  );
}

async function stopProcess(proc: ChildProcess | undefined) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill();
  await Promise.race([
    new Promise<void>((resolveExit) => {
      proc.once("exit", () => resolveExit());
    }),
    new Promise<void>((resolveTimeout) => {
      setTimeout(resolveTimeout, 3_000);
    }),
  ]);
}

async function assertNoClientTokens(page: Page) {
  const state = await page.evaluate(() => {
    const win = globalThis as unknown as {
      localStorage: { length: number };
      sessionStorage: { length: number };
      document: { cookie: string };
    };
    return {
      localLength: win.localStorage.length,
      sessionLength: win.sessionStorage.length,
      documentCookie: win.document.cookie,
    };
  });
  expect(state.localLength).toBe(0);
  expect(state.sessionLength).toBe(0);
  expect(state.documentCookie).not.toContain("access_token");
  expect(state.documentCookie).not.toContain("refresh_token");
}

test.describe.serial("Session security end-to-end journeys", () => {
  const runId = randomUUID();
  const userEmail = `user-${runId}@e2e.test`;
  const userName = "E2E Attendee";
  const userPassword = `UserPass!${runId.slice(0, 8)}`;
  const adminEmail = `admin-${runId}@e2e.test`;
  const adminName = "E2E Admin";
  const adminPassword = `AdminPass!${runId.slice(0, 8)}`;

  let originalEnvTest: string | null = null;
  let pool: PgPool | undefined;
  let apiProcess: ChildProcess | undefined;
  let webProcess: ChildProcess | undefined;

  test.beforeAll(async () => {
    if (!existsSync(apiEntry) || !existsSync(webDistIndex)) {
      throw new Error(
        "Build outputs are missing. Run pnpm build before pnpm test:e2e.",
      );
    }
    if (!existsSync(envTestPath)) {
      throw new Error(
        "apps/api/.env.test with KATA_TEST_PASSWORD is required.",
      );
    }

    originalEnvTest = readFileSync(envTestPath, "utf8");
    const parsedEnv = dotenv.parse(originalEnvTest);
    const testPassword = parsedEnv.KATA_TEST_PASSWORD;
    if (!testPassword || !/\S/.test(testPassword)) {
      throw new Error("KATA_TEST_PASSWORD is missing in apps/api/.env.test.");
    }

    const dbUrl = `postgresql://tickets_test:${encodeURIComponent(testPassword)}@127.0.0.1:55433/tickets_test`;
    pool = new Pool({ connectionString: dbUrl });
    const identity = await pool.query<{ database: string; user: string }>(
      "SELECT current_database() AS database, current_user AS user",
    );
    expect(identity.rows[0]).toEqual({
      database: "tickets_test",
      user: "tickets_test",
    });

    const adminHash = await bcrypt.hash(adminPassword, 10);
    await pool.query(
      'INSERT INTO users(id, name, email, "passwordHash", role) VALUES ($1, $2, $3, $4, $5::"Role")',
      [randomUUID(), adminName, adminEmail, adminHash, "ADMIN"],
    );

    const e2eEnv = [
      `KATA_TEST_PASSWORD=${testPassword}`,
      "PORT=8000",
      `JWT_ACCESS_SECRET=${randomBytes(32).toString("hex")}`,
      `WEB_ORIGIN=${webUrl}`,
    ].join("\n");
    writeFileSync(envTestPath, `${e2eEnv}\n`, "utf8");

    apiProcess = spawn(process.execPath, [apiEntry], {
      cwd: resolve(rootDir, "apps/api"),
      env: { ...process.env, NODE_ENV: "test", PORT: "8000" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForHttpReady(
      `${apiUrl}/api/ready`,
      200,
      apiProcess,
      "Built API server",
    );

    webProcess = spawn(
      process.execPath,
      [
        viteBin,
        "preview",
        "--host",
        "localhost",
        "--port",
        "5173",
        "--strictPort",
      ],
      {
        cwd: resolve(rootDir, "apps/web"),
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    await waitForHttpReady(webUrl, 200, webProcess, "Vite preview server");
  });

  test.afterAll(async () => {
    try {
      await stopProcess(webProcess);
      await stopProcess(apiProcess);
      if (pool) {
        try {
          const users = await pool.query<{ id: string }>(
            "SELECT id FROM users WHERE email = ANY($1::text[])",
            [[userEmail, adminEmail]],
          );
          const ids = users.rows.map((row) => row.id);
          if (ids.length > 0) {
            await pool.query(
              'DELETE FROM sessions WHERE "userId" = ANY($1::uuid[])',
              [ids],
            );
            await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
              ids,
            ]);
          }
        } finally {
          await pool.end();
        }
      }
    } finally {
      if (originalEnvTest !== null) {
        writeFileSync(envTestPath, originalEnvTest, "utf8");
      }
    }
  });

  test("registers, requires explicit login, persists /me on reload, and stores zero client tokens", async ({
    page,
    context,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("form", { name: /sign in/i })).toBeVisible();

    await page.goto("/register");
    await page.getByLabel("Full name").fill(userName);
    await page.getByLabel("Email").fill(userEmail);
    await page.getByLabel("Password").fill(userPassword);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByText(`Account created for ${userEmail}. Please sign in.`),
    ).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await assertNoClientTokens(page);

    await page.getByLabel("Email").fill(userEmail);
    await page.getByLabel("Password").fill(userPassword);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole("heading", { name: `Welcome, ${userName}` }),
    ).toBeVisible();
    await expect(page.getByText("Authenticated session (USER)")).toBeVisible();

    const cookies = await context.cookies(`${apiUrl}/api/auth`);
    expect(cookies.find((c) => c.name === "access_token")?.httpOnly).toBe(true);
    expect(cookies.find((c) => c.name === "refresh_token")?.httpOnly).toBe(
      true,
    );
    await assertNoClientTokens(page);

    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole("heading", { name: `Welcome, ${userName}` }),
    ).toBeVisible();
    await assertNoClientTokens(page);
  });

  test("enforces USER vs ADMIN route guards", async ({ browser }) => {
    const userContext = await browser.newContext();
    try {
      const userPage = await userContext.newPage();
      await userPage.goto("/login");
      await userPage.getByLabel("Email").fill(userEmail);
      await userPage.getByLabel("Password").fill(userPassword);
      await userPage.getByRole("button", { name: "Sign in" }).click();
      await expect(userPage).toHaveURL(/\/dashboard$/);

      await userPage.goto("/admin");
      await expect(
        userPage.getByRole("heading", { name: "Access denied" }),
      ).toBeVisible();
      await expect(userPage.getByRole("alert")).toContainText(
        /administrator privileges are required/i,
      );
      await userPage.getByRole("button", { name: "Sign out" }).first().click();
      await expect(userPage).toHaveURL(/\/login$/);
    } finally {
      await userContext.close();
    }

    const adminContext = await browser.newContext();
    try {
      const adminPage = await adminContext.newPage();
      await adminPage.goto("/login");
      await adminPage.getByLabel("Email").fill(adminEmail);
      await adminPage.getByLabel("Password").fill(adminPassword);
      await adminPage.getByRole("button", { name: "Sign in" }).click();
      await expect(adminPage).toHaveURL(/\/dashboard$/);
      await expect(
        adminPage.getByText("Authenticated session (ADMIN)"),
      ).toBeVisible();

      await adminPage.goto("/admin");
      await expect(
        adminPage.getByRole("heading", { name: "Admin workspace" }),
      ).toBeVisible();
      await assertNoClientTokens(adminPage);

      await adminPage.getByRole("button", { name: "Sign out" }).click();
      await expect(adminPage).toHaveURL(/\/login$/);
    } finally {
      await adminContext.close();
    }
  });

  test("coordinates concurrent multi-tab refresh without false reuse revocation and syncs logout across tabs", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    try {
      const page1 = await context.newPage();
      await page1.goto("/login");
      await page1.getByLabel("Email").fill(userEmail);
      await page1.getByLabel("Password").fill(userPassword);
      await page1.getByRole("button", { name: "Sign in" }).click();
      await expect(page1).toHaveURL(/\/dashboard$/);

      const page2 = await context.newPage();
      await page2.goto("/dashboard");
      await expect(
        page2.getByRole("heading", { name: `Welcome, ${userName}` }),
      ).toBeVisible();

      // Remove only the short-lived access cookie so both tabs must renew using the shared refresh cookie.
      const beforeCookies = await context.cookies();
      await context.clearCookies();
      await context.addCookies(
        beforeCookies.filter((cookie) => cookie.name !== "access_token"),
      );

      const refreshStatuses: number[] = [];
      context.on("response", (response) => {
        if (
          response.url() === `${apiUrl}/api/auth/refresh` &&
          response.request().method() === "POST"
        ) {
          refreshStatuses.push(response.status());
        }
      });

      await Promise.all([
        page1.getByRole("button", { name: "Refresh session" }).click(),
        page2.getByRole("button", { name: "Refresh session" }).click(),
      ]);

      await expect
        .poll(() => refreshStatuses.length, { timeout: 5_000 })
        .toBe(1);
      expect(refreshStatuses).toEqual([200]);

      const sessions = await pool!.query<{
        revokedAt: Date | null;
        retiredCount: number;
      }>(
        `SELECT s."revokedAt", cardinality(s."retiredRefreshTokenHashes")::int AS "retiredCount"
         FROM sessions s
         JOIN users u ON u.id = s."userId"
         WHERE u.email = $1
         ORDER BY s."createdAt" DESC
         LIMIT 1`,
        [userEmail],
      );
      expect(sessions.rows[0]?.revokedAt).toBeNull();
      expect(sessions.rows[0]?.retiredCount).toBe(1);

      await Promise.all([page1.reload(), page2.reload()]);
      await expect(
        page1.getByRole("heading", { name: `Welcome, ${userName}` }),
      ).toBeVisible();
      await expect(
        page2.getByRole("heading", { name: `Welcome, ${userName}` }),
      ).toBeVisible();

      await page1.getByRole("button", { name: "Sign out" }).first().click();
      await expect(page1).toHaveURL(/\/login$/);
      await expect(page2).toHaveURL(/\/login$/);

      const revokedCheck = await pool!.query<{ revokedAt: Date | null }>(
        `SELECT s."revokedAt"
         FROM sessions s
         JOIN users u ON u.id = s."userId"
         WHERE u.email = $1
         ORDER BY s."createdAt" DESC
         LIMIT 1`,
        [userEmail],
      );
      expect(revokedCheck.rows[0]?.revokedAt).not.toBeNull();

      await assertNoClientTokens(page1);
      await assertNoClientTokens(page2);
    } finally {
      await context.close();
    }
  });
});
