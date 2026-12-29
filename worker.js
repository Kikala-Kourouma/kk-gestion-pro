const cors = {
  "Access-Control-Allow-Origin": "https://kk-gestion-pro-app.bombakikala.workers.dev",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({ ok: true, service: "KK GESTION PRO API" }, { headers: cors });
    }
    if (url.pathname !== "/api/state") return new Response("Not found", { status: 404, headers: cors });
    if (!env.DB) return Response.json({ error: "D1 binding DB missing" }, { status: 500, headers: cors });
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT data, updated_at FROM app_state WHERE id = 1").first();
      return Response.json({ state: row ? JSON.parse(row.data) : null, updated_at: row?.updated_at || null }, { headers: cors });
    }
    if (request.method === "PUT") {
      let body;
      try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors }); }
      if (!body || typeof body.state !== "object" || !body.state) return Response.json({ error: "state is required" }, { status: 400, headers: cors });
      const data = JSON.stringify(body.state);
      await env.DB.prepare("INSERT INTO app_state (id, data, updated_at) VALUES (1, ?, CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP").bind(data).run();
      return Response.json({ ok: true, updated_at: new Date().toISOString() }, { headers: cors });
    }
    return new Response("Method not allowed", { status: 405, headers: cors });
  }
};
