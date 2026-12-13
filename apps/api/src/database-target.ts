import type { targets } from "./load-env";
export type Mode = keyof typeof targets;
export type Identity = { db: string; role: string; schema: string };
export async function migrate(
  mode: Mode,
  url: string | undefined,
  inspect: (url: string) => Promise<Identity>,
  deploy: (url: string) => void,
) {
  if (url) deploy(url);
}
