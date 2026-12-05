const API_BASE = "https://api.kivuruge.co.tz";
let authMode = "login";
let currentCategory = "all";
let chatPollTimer = null;

function getToken() {
  return localStorage.getItem("kivuruge_token") || localStorage.getItem("token");
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = "flex";
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = "none";
}

function switchAuthMode(mode) {
  authMode = mode;
  const regFields = document.getElementById("registerFields");
  if (regFields) regFields.style.display = mode === "register" ? "block" : "none";
}

async function submitAuth() {
  const phone = (document.getElementById("authPhone")?.value || "").trim();
  const password = (document.getElementById("authPassword")?.value || "").trim();
  const handle = (document.getElementById("authHandle")?.value || "").trim();
  const fullName = (document.getElementById("authFullName")?.value || "").trim();
  const msgEl = document.getElementById("authMsg");

  const endpoint = authMode === "register" ? "/v1/auth/register" : "/v1/auth/login";
  const body = authMode === "register"
    ? { phone_number: phone, password, handle, full_name: fullName }
    : { phone_number: phone, password };

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      if (msgEl) msgEl.textContent = data.detail || "Authentication failed";
      return;
    }
    const token = data.access_token || data.token;
    if (token) localStorage.setItem("kivuruge_token", token);
    closeModal("authModal");
    updateUserHeader();
    loadStyles();
  } catch (e) {
    if (msgEl) msgEl.textContent = "Network error. Try again.";
  }
}

async function updateUserHeader() {
  const token = getToken();
  if (!token) return;
  try {
    const res = await fetch(`${API_BASE}/v1/wallet/balances`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (!res.ok) return;
    const data = await res.json();
    const coinEl = document.getElementById("coinBalance");
    if (coinEl) coinEl.textContent = `${data.user_coins ?? 0} Coins`;
    const joinBtn = document.getElementById("joinBtn");
    if (joinBtn) joinBtn.textContent = "Account";
  } catch (e) {}
}

async function loadStyles(category = currentCategory) {
  currentCategory = category;
  const feed = document.getElementById("stylesFeed");
  if (!feed) return;
  try {
    const url = category && category !== "all"
      ? `${API_BASE}/v1/styles/feed?category=${encodeURIComponent(category)}`
      : `${API_BASE}/v1/styles/feed`;
    const res = await fetch(url);
    if (!res.ok) {
      feed.innerHTML = `<p style="text-align:center;color:#888;">Could not load styles yet.</p>`;
      return;
    }
    const data = await res.json();
    const styles = Array.isArray(data) ? data : (data.items || []);
    if (!styles.length) {
      feed.innerHTML = `<p style="text-align:center;color:#888;margin-top:40px;">No styles yet. Tap + Create Style to upload the first one!</p>`;
      return;
    }
    feed.innerHTML = styles.map(s => `
      <div style="background:#18181b;border:1px solid #27272a;border-radius:16px;padding:14px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div>
            <strong style="color:#fff;">${s.title}</strong>
            <div style="font-size:11px;color:#a1a1aa;">@${s.creator_handle || "creator"}</div>
          </div>
          <span style="font-size:12px;color:#f59e0b;font-weight:700;">${s.coin_price || 15} Coins</span>
        </div>
        ${s.preview_video_url ? `<video src="${s.preview_video_url}" controls playsinline style="width:100%;border-radius:12px;max-height:360px;background:#000;"></video>` : ""}
        <div style="font-size:12px;color:#a1a1aa;margin-top:8px;">${s.category || "style"} • ${s.copy_count || 0} copies</div>
      </div>
    `).join("");
  } catch (e) {
    feed.innerHTML = `<p style="text-align:center;color:#888;">Connecting to Kivuruge...</p>`;
  }
}

async function publishNewStyle() {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }

  const studio = document.getElementById("studioModal") || document;
  const titleEl =
    document.getElementById("styleTitleInput") ||
    document.getElementById("styleTitle") ||
    studio.querySelector('input[type="text"]');
  const categoryEl =
    document.getElementById("styleCategoryInput") ||
    document.getElementById("styleCategory") ||
    studio.querySelector("select");
  const fileInput =
    document.getElementById("styleVideoInput") ||
    studio.querySelector('input[type="file"]');
  const msgEl = document.getElementById("studioMsg");

  const title = (titleEl?.value || "").trim();
  const category = (categoryEl?.value || "dance").toLowerCase();
  const file = fileInput?.files?.[0];

  if (!title || !file) {
    if (msgEl) msgEl.textContent = "Please add a title and choose a video.";
    return;
  }

  try {
    // Step 1: Request presigned Cloudflare R2 upload URLs
    if (msgEl) msgEl.textContent = "1/3 Preparing Cloudflare R2 upload...";
    const urlRes = await fetch(`${API_BASE}/v1/styles/upload-urls`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (!urlRes.ok) {
      const err = await urlRes.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = err.detail || "Could not get upload URL.";
      return;
    }
    const urls = await urlRes.json();
    const prev = urls.preview_video || {};
    const rig = urls.motion_rig || {};
    const uploadUrl = prev.upload_url || prev.url;
    const publicUrl = prev.public_url || prev.file_url || (uploadUrl ? uploadUrl.split("?")[0] : "");
    const rigKey = rig.key || rig.r2_key || "styles/default_rig.json";

    // Step 2: Upload MP4 straight to Cloudflare R2
    if (msgEl) msgEl.textContent = "2/3 Uploading video straight to Cloudflare R2...";
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type || "video/mp4" },
      body: file
    });
    if (!putRes.ok) {
      if (msgEl) msgEl.textContent = `R2 upload failed (${putRes.status}). Check R2 CORS policy.`;
      return;
    }

    // Step 3: Save style metadata to PostgreSQL
    if (msgEl) msgEl.textContent = "3/3 Publishing style to feed...";
    const pubRes = await fetch(`${API_BASE}/v1/styles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        title,
        category,
        rig_r2_key: rigKey,
        preview_video_url: publicUrl,
        coin_price: 15
      })
    });

    if (pubRes.ok) {
      if (msgEl) msgEl.textContent = "Published!";
      if (titleEl) titleEl.value = "";
      if (fileInput) fileInput.value = "";
      closeModal("studioModal");
      loadStyles();
    } else {
      const err = await pubRes.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = err.detail || "Failed to save style.";
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Upload error: " + (e.message || "Check connection.");
  }
}

async function topUpWallet() {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }
  const coins = Number(document.getElementById("topupCoinsInput")?.value || 20);
  const phone = (document.getElementById("topupPhoneInput")?.value || "").trim();
  const msgEl = document.getElementById("walletMsg");

  try {
    if (msgEl) msgEl.textContent = "Sending Snippe USSD prompt to your phone...";
    const res = await fetch(`${API_BASE}/v1/wallet/topup/mobile-money`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ coins, phone_number: phone })
    });
    const data = await res.json().catch(() => ({}));
    if (msgEl) {
      msgEl.textContent = res.ok
        ? `USSD sent! Approve ${data.amount_tzs} TZS on your phone.`
        : (data.detail || "Top-up failed.");
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Network error.";
  }
}

function countWords(text) {
  const cleaned = text.trim().replace(/\s+/g, " ");
  return cleaned ? cleaned.split(" ").length : 0;
}

function updateChatWordCount() {
  const input = document.getElementById("chatInput");
  const counter = document.getElementById("chatWordCounter");
  const btn = document.getElementById("chatSendBtn");
  if (!input || !counter || !btn) return;
  const words = countWords(input.value);

  counter.textContent = `${words} / 30 words`;
  if (words > 30) {
    counter.style.color = "#f87171";
    btn.disabled = true;
    btn.style.opacity = "0.5";
  } else {
    counter.style.color = "#4ade80";
    btn.disabled = words === 0;
    btn.style.opacity = words === 0 ? "0.5" : "1";
  }
}

function insertChatEmoji(emoji) {
  const input = document.getElementById("chatInput");
  if (!input) return;
  input.value = (input.value ? input.value + " " : "") + emoji + " ";
  input.focus();
  updateChatWordCount();
}

async function loadChatMessages() {
  try {
    const res = await fetch(`${API_BASE}/v1/chat/messages?limit=50`);
    if (!res.ok) return;
    const msgs = await res.json();
    const box = document.getElementById("chatMessages");
    if (!box) return;
    box.innerHTML = msgs.length
      ? msgs.map(m => `
          <div style="background:#1c1c1c; padding:10px 12px; border-radius:12px; border:1px solid #2a2a2a;">
            <div style="font-size:11px; color:#ff7a3d; font-weight:700; margin-bottom:3px;">${m.sender_name}</div>
            <div style="font-size:14px; color:#f3f3f3; line-height:1.4; word-break:break-word;">${m.body}</div>
          </div>
        `).join("")
      : `<div style="text-align:center; color:#777; margin-top:40px;">No messages yet. Drop the first vibe! 🔥</div>`;
    box.scrollTop = box.scrollHeight;
  } catch (e) {
    console.error("Chat load error:", e);
  }
}

async function sendChatMessage() {
  const input = document.getElementById("chatInput");
  const words = countWords(input.value);
  if (words === 0 || words > 30) return;

  const token = getToken();
  if (!token) {
    closeChatDrawer();
    openModal("authModal");
    return;
  }

  const bodyText = input.value.trim();
  input.value = "";
  updateChatWordCount();

  const res = await fetch(`${API_BASE}/v1/chat/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({ body: bodyText })
  });

  if (res.ok) {
    await loadChatMessages();
  } else {
    const err = await res.json().catch(() => ({}));
    alert(err.detail || "Could not send message.");
  }
}

function openChatDrawer() {
  document.getElementById("chatDrawer").style.display = "flex";
  updateChatWordCount();
  loadChatMessages();
  chatPollTimer = setInterval(loadChatMessages, 4000);
}

function closeChatDrawer() {
  document.getElementById("chatDrawer").style.display = "none";
  if (chatPollTimer) clearInterval(chatPollTimer);
}

document.addEventListener("DOMContentLoaded", () => {
  updateUserHeader();
  loadStyles();
});
