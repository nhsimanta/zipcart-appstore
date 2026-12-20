// pm2: cd ~/zipcart-appstore && pm2 start deploy/ecosystem.config.cjs && pm2 save
// মান বসে /etc/zipcart-store.env থেকে (setup-subdomain.sh বানায়, chmod 600) — Git-এ কোনো গোপন মান নেই।
const fs = require("fs");
const env = {};
try {
  for (const l of fs.readFileSync("/etc/zipcart-store.env", "utf8").split("\n")) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch (e) { console.error("/etc/zipcart-store.env পড়া যায়নি:", e.message); process.exit(1); }
module.exports = { apps: [{
  name: "zipcart-store", script: "server.js", cwd: __dirname + "/..",
  node_args: "--max-old-space-size=512", max_memory_restart: "700M",
  env: { NODE_ENV: "production", STORE_AUTOSTART: "1", PORT: "4100", TRUST_PROXY: "1", ...env },
  autorestart: true, time: true,
}] };
