export async function onRequest({ request, env, params }) {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const jscode = (env.AMAP_SECURITY_JS_CODE || "").trim();
  if (!jscode) {
    return new Response(JSON.stringify({ error: "AMAP_SECURITY_JS_CODE is not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const incomingUrl = new URL(request.url);
  const pathParts = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const subPath = pathParts.filter(Boolean).join("/");

  // 按高德地图 JS API 2.0 官方代理规范将请求分流至对应官方域名
  let upstreamOrigin = "https://restapi.amap.com";
  if (subPath.startsWith("v4/map/styles")) {
    upstreamOrigin = "https://webapi.amap.com";
  } else if (subPath.startsWith("v3/vectormap")) {
    upstreamOrigin = "https://fmap01.amap.com";
  }

  const targetUrl = new URL(`${upstreamOrigin}/${subPath}`);
  incomingUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });
  targetUrl.searchParams.set("jscode", jscode);

  const forwardHeaders = new Headers();
  for (const name of ["accept", "accept-language", "content-type", "user-agent", "referer", "origin"]) {
    const val = request.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }

  const init = {
    method,
    headers: forwardHeaders,
    redirect: "follow",
  };
  if (method === "POST") {
    init.body = await request.arrayBuffer();
  }

  try {
    const upstreamResp = await fetch(targetUrl.toString(), init);
    const respHeaders = new Headers();
    for (const name of ["content-type", "cache-control"]) {
      const val = upstreamResp.headers.get(name);
      if (val) respHeaders.set(name, val);
    }
    return new Response(upstreamResp.body, {
      status: upstreamResp.status,
      headers: respHeaders,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: `Upstream fetch failed: ${err.message}` }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
}
