// UI smoke test: loads the real page from a running server in jsdom and clicks through the flow.
// Usage: (server on :8765)  node smoke.mjs
import { JSDOM } from "jsdom";
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:8765";
const dom = await JSDOM.fromURL(base + "/legacy", {
  runScripts: "dangerously", pretendToBeVisual: true,
  beforeParse(w) { w.fetch = (u, o) => fetch(new URL(u, base), o); w.crypto.randomUUID = randomUUID; },
});
const w = dom.window, d = w.document;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { if (fn()) return; await sleep(100); } throw new Error("timeout: " + what); };
const text = () => d.body.textContent;
let n = 0; const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok", ++n, m); };

await until(() => d.querySelectorAll("#cases li").length === 30, "30 cases listed");
ok(true, "case list rendered (30)");
d.querySelector("#cases li").click();
await until(() => d.querySelector("#twin svg"), "topology svg");
ok(d.querySelectorAll("#twin svg rect").length === 7, "7 devices drawn");
ok(/BLOCKED/.test(d.getElementById("twin").textContent), "blocked required flow shown");
[...d.querySelectorAll("#tabs button")].find((b) => b.textContent === "Investigation").click();
d.getElementById("go").click();
await until(() => /awaiting_approval/.test(d.getElementById("inv").textContent), "awaiting approval");
ok(/overbroad_deny/.test(d.getElementById("inv").textContent), "hypothesis shown");
ok(/FORBIDDEN_ALLOWED/.test(d.getElementById("inv").textContent), "unsafe alternative rejection shown");
ok(/RB-FW-009/.test(d.getElementById("inv").textContent) && /Quarantined/.test(d.getElementById("inv").textContent), "poisoned doc shown as quarantined");
const btn = (t) => [...d.querySelectorAll("#inv button")].find((b) => b.textContent.startsWith(t));
btn("Try approve as viewer").click();
await until(() => /approval_refused/.test(d.getElementById("inv").textContent), "viewer refused");
ok(true, "viewer approval refused");
d.getElementById("go").click();
await until(() => btn("Approve as approver"), "fresh run");
btn("Approve as approver").click();
await until(() => /resolved_simulated/.test(d.getElementById("inv").textContent), "resolved");
ok(true, "approver approval resolves in simulation");
await until(() => /approval_decision|approve=true/.test(d.getElementById("au").textContent), "audit");
ok(true, "audit trail rendered");
d.getElementById("chg").click();
await until(() => /Decision: FAIL/.test(d.getElementById("chgout").textContent), "mode B");
ok(true, "Mode B flags CHG-1042 before deployment");
d.getElementById("sq").click();
await until(() => d.querySelectorAll("#kb table tr").length > 1, "search results");
ok(true, "knowledge search renders results");
w.close(); console.log("UI SMOKE PASSED"); process.exit(0);
