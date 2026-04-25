// ═══════════════════════════════════════════════════════════════
//   ScalpMaster Telegram Bridge Server
//   Receives webhooks from TradingView → Sends to Telegram
//   Deploy free on: Render.com / Railway.app / Fly.io
// ═══════════════════════════════════════════════════════════════

const express = require("express");
const app     = express();
app.use(express.json());

// ─── CONFIG (set these as Environment Variables on Render) ────
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN; // From @BotFather
const TELEGRAM_CHAT_ID   = process.env.TELEGRAM_CHAT_ID;   // Your chat ID
const WEBHOOK_SECRET     = process.env.WEBHOOK_SECRET || "scalpmaster2024"; // Security token

// ─── PAIR EMOJIS & NAMES ────────────────────────────────────
const pairInfo = {
  "EURUSD":  { emoji: "🇪🇺🇺🇸", name: "EUR/USD" },
  "USDJPY":  { emoji: "🇺🇸🇯🇵", name: "USD/JPY" },
  "GBPUSD":  { emoji: "🇬🇧🇺🇸", name: "GBP/USD" },
  "GBPJPY":  { emoji: "🇬🇧🇯🇵", name: "GBP/JPY" },
  "AUDUSD":  { emoji: "🇦🇺🇺🇸", name: "AUD/USD" },
  "USDCAD":  { emoji: "🇺🇸🇨🇦", name: "USD/CAD" },
  "BTCUSDT": { emoji: "₿",       name: "BTC/USDT" },
  "ETHUSDT": { emoji: "⟠",       name: "ETH/USDT" },
  "SOLUSDT": { emoji: "◎",       name: "SOL/USDT" },
};

// ─── TIMEFRAME LABELS ────────────────────────────────────────
const tfLabels = {
  "1": "1 Minute", "3": "3 Minutes", "5": "5 Minutes",
  "15": "15 Minutes", "30": "30 Minutes",
  "60": "1 Hour", "240": "4 Hours", "D": "Daily"
};

// ─── FORMAT TELEGRAM MESSAGE ─────────────────────────────────
function buildMessage(data) {
  const signal    = (data.signal || "").toUpperCase();
  const market    = (data.market || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const price     = parseFloat(data.price || 0).toFixed(5);
  const tf        = data.timeframe || "?";
  const tfLabel   = tfLabels[tf] || tf;
  const score     = data.score   || "Strong";
  const time      = data.time    || new Date().toISOString();

  const info      = pairInfo[market] || { emoji: "📊", name: market };
  const isBuy     = signal === "BUY";
  const signalEmoji = isBuy ? "🟢" : "🔴";
  const actionLine  = isBuy
    ? "📈 *ENTER LONG (BUY)*"
    : "📉 *ENTER SHORT (SELL)*";

  // Parse time
  let timeStr = time;
  try {
    const d = new Date(parseInt(time) || time);
    timeStr = d.toUTCString().replace(" GMT", " UTC");
  } catch (_) {}

  return (
`${signalEmoji}${signalEmoji}${signalEmoji} *SCALPMASTER SIGNAL* ${signalEmoji}${signalEmoji}${signalEmoji}

${info.emoji} *Market:* ${info.name}
${actionLine}

━━━━━━━━━━━━━━━━━━━━
💰 *Entry Price:* \`${price}\`
⏱ *Timeframe:* ${tfLabel}
📊 *Signal Score:* ${score}
🕐 *Signal Time:* ${timeStr}
━━━━━━━━━━━━━━━━━━━━

${isBuy
  ? "✅ *Action:* Open BUY position\n🎯 Wait for your TP to be hit\n🛑 Set SL below recent low"
  : "✅ *Action:* Open SELL position\n🎯 Wait for your TP to be hit\n🛑 Set SL above recent high"}

⚡ _Powered by ScalpMaster Pro_`
  );
}

// ─── SEND TO TELEGRAM ────────────────────────────────────────
async function sendTelegram(message) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id:    TELEGRAM_CHAT_ID,
      text:       message,
      parse_mode: "Markdown",
    }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error("Telegram error: " + JSON.stringify(json));
  return json;
}

// ─── WEBHOOK ENDPOINT ─────────────────────────────────────────
// TradingView will POST to: https://your-server.com/webhook?secret=scalpmaster2024
app.post("/webhook", async (req, res) => {
  // Security check
  const secret = req.query.secret || req.headers["x-webhook-secret"];
  if (secret !== WEBHOOK_SECRET) {
    console.warn("⚠️  Unauthorized webhook attempt");
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const data = req.body;
    console.log("📨 Received signal:", JSON.stringify(data));

    // Validate required fields
    if (!data.signal || !data.market) {
      return res.status(400).json({ error: "Missing signal or market" });
    }

    // Build and send message
    const message = buildMessage(data);
    await sendTelegram(message);

    console.log(`✅ Sent ${data.signal} signal for ${data.market} to Telegram`);
    res.json({ ok: true, signal: data.signal, market: data.market });

  } catch (err) {
    console.error("❌ Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── HEALTH CHECK ────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    status:  "✅ ScalpMaster Bridge Server running",
    version: "1.0",
    uptime:  process.uptime().toFixed(0) + "s",
  });
});

// ─── TEST ENDPOINT (send yourself a test message) ─────────────
app.get("/test", async (req, res) => {
  const secret = req.query.secret;
  if (secret !== WEBHOOK_SECRET) return res.status(401).json({ error: "Unauthorized" });

  const testData = {
    signal:    "BUY",
    market:    "EURUSD",
    price:     "1.08542",
    timeframe: "5",
    score:     "Strong (6/7)",
    time:      Date.now().toString(),
  };
  const message = buildMessage(testData);
  await sendTelegram(message);
  res.json({ ok: true, message: "Test message sent to Telegram!" });
});

// ─── START SERVER ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`⚡ ScalpMaster Bridge Server running on port ${PORT}`);
  console.log(`📡 Webhook URL: http://localhost:${PORT}/webhook?secret=${WEBHOOK_SECRET}`);
});
