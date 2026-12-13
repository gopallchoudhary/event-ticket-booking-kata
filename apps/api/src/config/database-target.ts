import { targets } from "./env";

export type Mode = keyof typeof targets;
export type Identity = { db: string; role: string; schema: string };

export async function migrate(
  mode: Mode,
  url: string | undefined,
  inspect: (url: string) => Promise<Identity>,
  deploy: (url: string) => void,
) {
  const checked = checkEndpoint(mode, url);
  checkIdentity(mode, await inspect(checked));
  deploy(checked);
}

export function checkEndpoint(mode: Mode, url: string | undefined) {
  const { name, port } = targets[mode];
  if (url) {
    const parsed = new URL(url);
    if (
      parsed.password &&
      url ===
        `postgresql://${name}:${parsed.password}@127.0.0.1:${port}/${name}`
    ) {
      return url;
    }
  }
  throw Error("Unsafe database target");
}

export function checkIdentity(mode: Mode, { db, role, schema }: Identity) {
  const { name } = targets[mode];
  if (db !== name || role !== name || schema !== "public") {
    throw Error("Unsafe database target");
  }
}
