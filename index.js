const axios = require("axios");
const TelegramBot = require("node-telegram-bot-api");

const SKUS = require("./skus");

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHAT_ID = process.env.CHAT_ID;

const PINCODE = "110017";

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// Multiple real browser user agents (Apple-safe)
const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1"
];

let lastStatus = {};

async function appleRequest(url) {
  const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

  const headers = {
    "User-Agent": ua,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    "Pragma": "no-cache",
    "Connection": "keep-alive",
    "Sec-Fetch-Mode": "cors",
    "Referer": "https://www.apple.com/in/shop/buy-iphone"
  };

  try {
    const response = await axios.get(url, {
      headers: headers,
      timeout: 8000,
      validateStatus: () => true // allow reading 4xx/5xx
    });

    if (response.status >= 500) {
      throw new Error("Server Error " + response.status);
    }

    return response.data;

  } catch (err) {
    console.log("🔁 Apple API Error:", err.message);

    await new Promise((res) => setTimeout(res, 4000));

    try {
      const retryUA = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

      const retry = await axios.get(url, {
        headers: { ...headers, "User-Agent": retryUA },
        timeout: 8000,
        validateStatus: () => true
      });

      if (retry.status >= 500) throw new Error("Retry server error");

      console.log("✅ Retry successful");
      return retry.data;

    } catch (retryErr) {
      console.log("❌ Retry failed:", retryErr.message);
      return null;
    }
  }
}

async function checkPickup() {
  for (const sku of Object.keys(SKUS)) {
    const url = `https://www.apple.com/in/shop/fulfillment-messages?pl=true&parts.0=${sku}&location=${PINCODE}`;

    const data = await appleRequest(url);
    if (!data) continue;

    const stores = data.body?.content?.pickupMessage?.stores || [];

    for (const store of stores) {
      const status = store.pickupDisplay;
      const quote = store.storePickupQuote;
      const storeName = store.storeName;

      const key = `${sku}-${store.storeNumber}`;

      if (status === "available" && lastStatus[key] !== "available") {
        bot.sendMessage(
          CHAT_ID,
          `📱 *iPhone 17 – ${SKUS[sku]}*\n` +
          `🎉 *Pickup Available!*\n\n` +
          `🏬 Store: ${storeName}\n` +
          `📦 ${quote}\n` +
          `📍 Pincode: ${PINCODE}\n\n` +
          `🔖 SKU: ${sku}`
        );
      }

      lastStatus[key] = status;
    }
  }

  const delay = 20000 + Math.floor(Math.random() * 15000); // 20–35 sec
  console.log(`⏳ Next check in ${(delay / 1000).toFixed(1)}s...`);

  setTimeout(checkPickup, delay);
}

checkPickup();

bot.on("message", (msg) => {
  if (msg.text === "/check") {
    bot.sendMessage(CHAT_ID, "🔍 Checking iPhone 17 256GB availability near 110017...");
    checkPickup();
  }
});
