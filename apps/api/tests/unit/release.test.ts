import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it.each(["migration", "readiness", "ok"])(
  "handles release outcome %s",
  (outcome) => {
    const root = mkdtempSync(join(tmpdir(), "api-release-"));
    try {
      writeFileSync(join(root, ".env"), "operator-owned");
      writeFileSync(join(root, "current"), "release-old");
      for (const name of ["release-old", "release-new"]) {
        mkdirSync(join(root, name));
        writeFileSync(join(root, name, "image"), name);
      }
      copyFileSync(
        "deploy/release.sh",
        join(root, "release-new", "release.sh"),
      );
      // Exercise the real release shell with isolated process boundaries.
      const result = spawnSync(
        "bash",
        [
          "-c",
          `
      docker() {
        echo "$API_IMAGE $*" >> calls
        [[ "$OUTCOME" != migration || "$*" != *"run --rm migrate"* ]]
      }
      curl() {
        case "$*" in
          *auth/me) echo 401 ;;
          *ready*) if [[ "$OUTCOME" == readiness && "$API_IMAGE" == release-new ]]; then echo 503; else echo 200; fi ;;
          *) echo 200 ;;
        esac
      }
      sleep() { :; }
      source release-new/release.sh
    `,
        ],
        {
          cwd: root,
          encoding: "utf8",
          env: { ...process.env, OUTCOME: outcome },
        },
      );
      const success = outcome === "ok";
      expect(result.status, result.stderr).toBe(success ? 0 : 1);
      const calls = readFileSync(join(root, "calls"), "utf8");
      expect(calls).toContain("run --rm migrate");
      expect(calls.includes(" up ")).toBe(outcome !== "migration");
      expect(/release-old .* up /.test(calls)).toBe(outcome === "readiness");
      expect(readFileSync(join(root, "current"), "utf8").trim()).toBe(
        success ? "release-new" : "release-old",
      );
      expect(readFileSync(join(root, ".env"), "utf8")).toBe("operator-owned");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
