// Connects your bot to the deployed site.  Usage:  node --env-file=.env scripts/telegram-setup.mjs
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, SITE_URL: site } = process.env;
if (!token || !secret || !site?.startsWith("https://")) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and an https:// SITE_URL first.");
  process.exit(1);
}
const call = async (method, body) =>
  (await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();

const url = `${site.replace(/\/+$/, "")}/api/telegram`;
console.log("webhook:", await call("setWebhook", { url, secret_token: secret, allowed_updates: ["message"] }));
console.log(
  "commands:",
  await call("setMyCommands", {
    commands: [
      { command: "new", description: "Newest launches (bnb or sol)" },
      { command: "chart", description: "Chart link for a token address" },
      { command: "launch", description: "Create your own token" },
      { command: "docs", description: "How it works" },
      { command: "help", description: "All commands" },
    ],
  }),
);
console.log("menu button:", await call("setChatMenuButton", { menu_button: { type: "web_app", text: "Launch", web_app: { url: site } } }));
