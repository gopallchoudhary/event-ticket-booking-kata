function parseTarget(value: string) {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  const params = url.searchParams;
  // Reject driver-specific connection overrides, including duplicate TLS options.
  if (
    !/^postgres(ql)?:$/.test(url.protocol) ||
    !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) ||
    !url.username ||
    !url.password ||
    url.hash ||
    (url.port && url.port !== "5432") ||
    !/^\/[\w-]+$/.test(url.pathname) ||
    params.getAll("sslmode").length !== 1 ||
    !["require", "verify-full"].includes(params.get("sslmode") ?? "") ||
    [...params.keys()].some(
      (key) => !["sslmode", "channel_binding"].includes(key),
    ) ||
    params.getAll("channel_binding").some((value) => value !== "require")
  )
    return;
  return url;
}

export function checkNeonTarget(direct: string, pooled: string) {
  const migration = parseTarget(direct);
  const runtime = parseTarget(pooled);
  if (!migration || !runtime || migration.hostname.includes("-pooler."))
    return false;
  return (
    runtime.hostname === migration.hostname.replace(".", "-pooler.") &&
    migration.pathname === runtime.pathname
  );
}
