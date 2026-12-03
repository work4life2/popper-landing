// node batch.mjs jobs.json  -> submits each {name, args, tool?} and records task ids into tasks.json
import fs from "node:fs";
import { mcp, jsonOf, textOf } from "/home/zk/code/Montage-Studio/dist/mcp/client.js";
const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const ledger = fs.existsSync("tasks.json") ? JSON.parse(fs.readFileSync("tasks.json", "utf8")) : {};
await Promise.all(jobs.map(async (j) => {
  if (ledger[j.name]) return console.log("skip", j.name, ledger[j.name]);
  for (let t = 0; t < 3; t++) {
    try {
      const r = await mcp("runway").call(j.tool ?? "generate_image", { rationale: "Generating brand imagery for the Popper landing page the user asked for", ...j.args });
      const o = jsonOf(r) ?? {};
      ledger[j.name] = o.taskId; console.log(j.name, o.taskId, "credits left", o.creditsRemaining ?? "?", o.taskId ? "" : textOf(r).slice(0, 300));
      return;
    } catch (e) { console.error(j.name, "retry", String(e).slice(0, 200)); }
  }
}));
fs.writeFileSync("tasks.json", JSON.stringify(ledger, null, 1));
