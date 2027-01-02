interface Env {
  DB: D1Database;
  ADMIN_PASSWORD?: string;
}

const MAX_NAME = 32;
const MAX_MESSAGE = 500;

function validName(name: string): boolean {
  return name.trim().length > 0 && name.length <= MAX_NAME;
}

function validMessage(message: string): boolean {
  return message.trim().length > 0 && message.length <= MAX_MESSAGE;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // API: latest messages
    if (url.pathname === "/api/messages" && request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT id, name, message, created_at FROM messages ORDER BY id DESC LIMIT 50"
      ).all();
      return Response.json({ messages: results.reverse() });
    }

    // API: post a message
    if (url.pathname === "/api/messages" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      if (!body || !validName(String(body.name ?? "")) || !validMessage(String(body.message ?? ""))) {
        return Response.json({ error: "name and message required (name<=32, message<=500)" }, { status: 400 });
      }
      const name = String(body.name).trim();
      const message = String(body.message).trim();
      await env.DB.prepare("INSERT INTO messages (name, message) VALUES (?, ?)").bind(name, message).run();
      const { results } = await env.DB.prepare(
        "SELECT id, name, message, created_at FROM messages ORDER BY id DESC LIMIT 1"
      ).all();
      return Response.json({ message: results[0] }, { status: 201 });
    }

    // Admin: login (password -> session token)
    if (url.pathname === "/admin/login" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      const pwd = String(body?.password ?? "");
      if (!env.ADMIN_PASSWORD || pwd !== env.ADMIN_PASSWORD) {
        return Response.json({ error: "密码错误" }, { status: 401 });
      }
      const token = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO admin_sessions (token, created_at) VALUES (?, ?)"
      ).bind(token, new Date().toISOString()).run();
      return Response.json({ token });
    }

    // Admin: list all messages (auth required)
    const authMatch = url.pathname === "/admin/messages" && request.method === "GET";
    if (authMatch) {
      const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/, "");
      const row = token
        ? await env.DB.prepare("SELECT token FROM admin_sessions WHERE token = ?").bind(token).first()
        : null;
      if (!row) return Response.json({ error: "未登录" }, { status: 401 });
      const { results } = await env.DB.prepare(
        "SELECT id, name, message, created_at FROM messages ORDER BY id DESC"
      ).all();
      return Response.json({ messages: results });
    }

    // Admin: delete one message (auth required)
    const delMatch = url.pathname.startsWith("/admin/messages/") && request.method === "DELETE";
    if (delMatch) {
      const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/, "");
      const row = token
        ? await env.DB.prepare("SELECT token FROM admin_sessions WHERE token = ?").bind(token).first()
        : null;
      if (!row) return Response.json({ error: "未登录" }, { status: 401 });
      const id = Number(url.pathname.split("/").pop());
      if (!Number.isInteger(id)) return Response.json({ error: "bad id" }, { status: 400 });
      await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
      return Response.json({ ok: true });
    }

    // Static frontend
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const indexReq = new Request(new URL("index.html", url).href);
      return fetch(indexReq);
    }
    if (url.pathname === "/app.js" || url.pathname === "/style.css" || url.pathname === "/admin.html"
        || url.pathname.startsWith("/vendor/")) {
      const fileReq = new Request(new URL(url.pathname.slice(1), url).href);
      return fetch(fileReq);
    }

    return Response.json({ error: "not found" }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
