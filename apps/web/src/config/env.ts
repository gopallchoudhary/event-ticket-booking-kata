export type WebEnvInput = Record<string, string | boolean | undefined>;

export function createWebEnv(_input: WebEnvInput): { VITE_API_URL: string } {
  return { VITE_API_URL: "" };
}
