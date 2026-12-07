export async function onRequest(context) {
  const req = context.request;
  const u = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  const rest = u.pathname.replace(/^\/api/, "") || "/";
  const target = "https://frontoffice-writer.hmdaoda4.workers.dev" + rest + u.search;
  const headers = new Headers();
  const ct = req.headers.get("content-type");
  if (ct) headers.set("content-type", ct);
  const tok = req.headers.get("x-upload-token");
  if (tok) headers.set("x-upload-token", tok);
  const init = { method: req.method, headers: headers, redirect: "follow" };
  if (req.method !== "GET" && req.method !== "HEAD") init.body = req.body;
  const r = await fetch(target, init);
  const out = new Headers(r.headers);
  out.delete("access-control-allow-origin");
  out.delete("access-control-allow-headers");
  out.delete("access-control-allow-methods");
  out.delete("vary");
  return new Response(r.body, { status: r.status, headers: out });
}
