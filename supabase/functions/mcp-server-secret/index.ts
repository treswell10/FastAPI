// mcp-server-secret — store / rotate / clear a remote MCP server's bearer token.
//
// POST { serverId: string, token: string | null }
//  * verifies the caller's JWT and that the server row belongs to them (RLS)
//  * writes the token with the service-role client into mcp_server_secrets,
//    a table that no browser-side role can read
//  * an empty/null token clears the secret and flips auth_type back to 'none'
//
// The token is never echoed back, logged, or returned in any response.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ ok: false, error: "Function is missing its Supabase configuration" }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return json({ ok: false, error: "Not signed in" }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) {
    return json({ ok: false, error: "Your session has expired — sign in again" }, 401);
  }

  let body: { serverId?: unknown; token?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Expected a JSON body with serverId and token" }, 400);
  }

  const serverId = typeof body.serverId === "string" ? body.serverId : "";
  if (!serverId) {
    return json({ ok: false, error: "Missing serverId" }, 400);
  }

  // Ownership check — RLS hides servers that aren't the caller's.
  const { data: server, error: serverError } = await userClient
    .from("mcp_servers")
    .select("id, transport")
    .eq("id", serverId)
    .maybeSingle();

  if (serverError) {
    return json({ ok: false, error: "Couldn't load that server" }, 500);
  }
  if (!server) {
    return json({ ok: false, error: "That server doesn't exist, or isn't yours" }, 404);
  }
  if (server.transport !== "http") {
    return json({ ok: false, error: "Only remote (https) servers use bearer tokens" }, 400);
  }

  const rawToken = typeof body.token === "string" ? body.token.trim() : "";
  const clearing = rawToken === "";

  if (!clearing && (rawToken.length < 8 || rawToken.length > 4096 || /[\r\n]/.test(rawToken))) {
    return json(
      { ok: false, error: "That token doesn't look right — paste the full token as a single line" },
      400,
    );
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (clearing) {
    const { error: deleteError } = await adminClient
      .from("mcp_server_secrets")
      .delete()
      .eq("server_id", serverId);
    if (deleteError) {
      return json({ ok: false, error: "Couldn't clear the stored token — try again" }, 500);
    }
  } else {
    const { error: upsertError } = await adminClient
      .from("mcp_server_secrets")
      .upsert({ server_id: serverId, bearer_token: rawToken }, { onConflict: "server_id" });
    if (upsertError) {
      return json({ ok: false, error: "Couldn't store the token — try again" }, 500);
    }
  }

  const { error: updateError } = await userClient
    .from("mcp_servers")
    .update({ auth_type: clearing ? "none" : "bearer" })
    .eq("id", serverId);

  if (updateError) {
    return json({ ok: false, error: "Token was saved but the server record didn't update — try again" }, 500);
  }

  return json({ ok: true, hasToken: !clearing }, 200);
});
