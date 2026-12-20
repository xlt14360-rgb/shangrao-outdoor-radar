export async function onRequestGet({ env }) {
  const key = (env.AMAP_KEY || "").trim();
  const hasSecret = Boolean((env.AMAP_SECURITY_JS_CODE || "").trim());
  const enabled = Boolean(key && hasSecret);

  return new Response(
    JSON.stringify(enabled ? { enabled: true, key, useProxy: true } : { enabled: false }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}
