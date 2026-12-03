// Thin CLI over Montage-Studio's Runway MCP client (reuses its stored OAuth grant).
// usage: node rw.mjs tools | node rw.mjs call <tool> '<json args>'
import { mcp, jsonOf, textOf } from "/home/zk/code/Montage-Studio/dist/mcp/client.js";
const [cmd, tool, args] = process.argv.slice(2);
const c = mcp("runway");
if (cmd === "tools") {
  const tools = await c.listTools();
  for (const t of tools) console.log(`## ${t.name}\n${(t.description ?? "").slice(0, Number(process.env.DLEN ?? 300))}\n`);
} else if (cmd === "schema") {
  const t = (await c.listTools()).find((x) => x.name === tool);
  console.log(t.description, "\n", JSON.stringify(t.inputSchema, null, 1));
} else if (cmd === "call") {
  const r = await c.call(tool, { rationale: "Generating brand assets for the Popper landing page (user-requested)", ...JSON.parse(args ?? "{}") });
  const j = jsonOf(r);
  console.log(j ? JSON.stringify(j, null, 1) : textOf(r));
}
// node rw.mjs wait <taskId> <outfile>
if (cmd === "wait") {
  const out = args;
  for (let i = 0; i < 120; i++) {
    let r;
    try { r = await c.call("get_task", { rationale: "poll Popper asset", id: tool }); }
    catch (e) { console.error("retry:", String(e).slice(0, 120)); await new Promise((s) => setTimeout(s, 5000)); continue; }
    const j = jsonOf(r) ?? {}; if (process.env.DBG) console.error("got", JSON.stringify(j).slice(0,150));
    const status = String(j.status ?? "").toUpperCase();
    if (/FAIL|CANCEL/.test(status)) { console.error("FAILED", JSON.stringify(j).slice(0, 800)); process.exit(1); }
    const txt = JSON.stringify(j) + textOf(r);
    const urls = [...txt.matchAll(/https:\/\/[^\s"'\\)\]]+/g)].map((m) => m[0]).filter((u) => /\.(png|jpe?g|webp|mp4|mp3|wav|webm)(\?|$)/i.test(u) && !/thumb|poster|preview/i.test(u));
    if ((/SUCCEEDED|COMPLETED/.test(status) || /^(image|video|audio|images|videos)$/.test(String(j.kind))) && urls.length) {
      const uniq = [...new Set(urls)]; if (process.env.DBG) console.error("urls", uniq.length);
      const fs = await import("node:fs");
      for (const [k, u] of uniq.entries()) {
        const f = uniq.length > 1 ? out.replace(/(\.\w+)$/, `-${k}$1`) : out;
        let b;
        for (let t = 0; t < 5; t++) { try { b = Buffer.from(await (await fetch(u)).arrayBuffer()); break; } catch (e) { console.error("dl retry"); await new Promise((s) => setTimeout(s, 3000)); } }
        fs.writeFileSync(f, b);
        console.log("saved", f, b.length);
      }
      process.exit(0);
    }
    await new Promise((s) => setTimeout(s, 8000));
  }
  console.error("timeout"); process.exit(1);
}
