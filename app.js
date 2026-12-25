const API_BASE = "https://api.kivuruge.co.tz";
let authMode = "login";
let currentCategory = "all";
let currentFeedSource = "official";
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

function openStudioModal() {
  if (!getToken()) {
    openModal("authModal");
    return;
  }
  openModal("studioModal");
}

function openWalletModal() {
  if (!getToken()) {
    openModal("authModal");
    return;
  }
  updateUserHeader();
  openModal("walletModal");
}

function switchAuthMode(mode) {
  authMode = mode;
  const regFields = document.getElementById("registerFields");
  const tabLogin = document.getElementById("tabLogin");
  const tabRegister = document.getElementById("tabRegister");
  if (regFields) regFields.style.display = mode === "register" ? "block" : "none";
  if (tabLogin) tabLogin.classList.toggle("active", mode === "login");
  if (tabRegister) tabRegister.classList.toggle("active", mode === "register");
}

function switchWalletTab(tab) {
  const topupPane = document.getElementById("walletTopupPane");
  const withdrawPane = document.getElementById("walletWithdrawPane");
  const tabTopup = document.getElementById("tabTopup");
  const tabWithdraw = document.getElementById("tabWithdraw");
  if (topupPane) topupPane.style.display = tab === "topup" ? "block" : "none";
  if (withdrawPane) withdrawPane.style.display = tab === "withdraw" ? "block" : "none";
  if (tabTopup) tabTopup.classList.toggle("active", tab === "topup");
  if (tabWithdraw) tabWithdraw.classList.toggle("active", tab === "withdraw");
}

function pickCoinPack(coins, btn) {
  const input = document.getElementById("topupCoinsInput");
  if (input) input.value = coins;
  document.querySelectorAll(".coin-pack").forEach(el => el.classList.remove("selected"));
  if (btn) btn.classList.add("selected");
}

function selectCategory(cat, btn) {
  document.querySelectorAll(".cat-chip").forEach(el => el.classList.remove("active"));
  if (btn) btn.classList.add("active");
  loadStyles(cat, currentFeedSource);
}

function switchFeedSource(source, btn) {
  currentFeedSource = source;
  document.getElementById("tabOfficialFeed")?.classList.toggle("active", source === "official");
  document.getElementById("tabCommunityFeed")?.classList.toggle("active", source === "community");
  loadStyles(currentCategory, source);
}

async function submitAuth() {
  const phone = (document.getElementById("authPhone")?.value || "").trim();
  const password = (document.getElementById("authPassword")?.value || "").trim();
  const handle = (document.getElementById("authHandle")?.value || "").trim();
  const fullName = (document.getElementById("authFullName")?.value || "").trim();
  const msgEl = document.getElementById("authMsg");

  if (!phone) {
    if (msgEl) msgEl.textContent = "Namba ya simu ni lazima (mf. 255712345678).";
    return;
  }

  const endpoint = authMode === "register" ? "/v1/auth/register" : "/v1/auth/login";
  const body = authMode === "register"
    ? { phone_number: phone, password, handle, full_name: fullName }
    : { phone_number: phone, password };

  try {
    if (msgEl) msgEl.textContent = "Connecting...";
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

    const kvrNum = data.registration_number || data.user?.registration_number;
    if (kvrNum) {
      localStorage.setItem("kivuruge_reg_no", kvrNum);
      const badge = document.getElementById("kvrRegBadge");
      const numEl = document.getElementById("kvrRegNumber");
      if (badge && numEl) {
        numEl.textContent = kvrNum;
        badge.style.display = "block";
      }
    }

    if (msgEl) msgEl.textContent = kvrNum ? `Karibu! Namba yako ni ${kvrNum}` : "";
    setTimeout(() => {
      closeModal("authModal");
      updateUserHeader();
      loadStyles(currentCategory, currentFeedSource);
    }, kvrNum ? 1000 : 100);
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
    const userCoins = data.user_coins ?? 0;
    const creatorTzs = data.creator_available_tzs ?? 0;

    const coinEl = document.getElementById("coinBalance");
    if (coinEl) coinEl.textContent = `${userCoins} Coins`;

    const walletCoins = document.getElementById("walletUserCoins");
    if (walletCoins) walletCoins.textContent = `${userCoins} Coins`;

    const walletTzs = document.getElementById("walletCreatorTzs");
    if (walletTzs) walletTzs.textContent = `${creatorTzs.toLocaleString()} TZS`;

    const savedKvr = data.registration_number || localStorage.getItem("kivuruge_reg_no");
    const joinBtn = document.getElementById("joinBtn");
    if (joinBtn) joinBtn.textContent = savedKvr ? savedKvr : "VIP Member";
  } catch (e) {}
}

async function loadStyles(category = currentCategory, source = currentFeedSource) {
  currentCategory = category;
  currentFeedSource = source;
  const feed = document.getElementById("stylesFeed");
  if (!feed) return;
  try {
    const params = new URLSearchParams();
    if (category && category !== "all") params.set("category", category);
    if (source === "official") params.set("official", "true");
    if (source === "community") params.set("official", "false");

    const qs = params.toString();
    const url = qs
      ? `${API_BASE}/v1/styles/feed?${qs}`
      : `${API_BASE}/v1/styles/feed`;
    const res = await fetch(url);
    if (!res.ok) {
      feed.innerHTML = `<div class="hero-card" style="text-align:center;">Could not load styles yet.</div>`;
      return;
    }
    const data = await res.json();
    const styles = Array.isArray(data) ? data : (data.items || []);
    if (!styles.length) {
      feed.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
  <span style="font-size:11px;color:#FCD34D;font-weight:700;">
    Shabiki (<span id="shabiki-count-${s.id}">${s.shabiki_count || 0}</span>)
  </span>
  <button type="button" onclick="setShabiki('${s.id}', true, this)"
    style="padding:2px 7px;border-radius:8px;border:1px solid #22C55E;background:rgba(34,197,94,0.15);color:#4ADE80;font-size:11px;font-weight:800;cursor:pointer;">
    ✅
  </button>
  <button type="button" onclick="setShabiki('${s.id}', false, this)"
    style="padding:2px 7px;border-radius:8px;border:1px solid #EF4444;background:rgba(239,68,68,0.15);color:#F87171;font-size:11px;font-weight:800;cursor:pointer;">
    ❌
  </button>
</div>
        <div class="hero-card" style="text-align:center;padding:28px 18px;">
          <div style="font-size:32px;margin-bottom:8px;">🎬</div>
          <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">Be the First Creator in This Category</h3>
          <p style="font-size:13px;color:#A1A1AA;margin-bottom:14px;">Publish your signature move now and earn 15 Coins every time someone remixes it.</p>
          <button class="btn-primary" onclick="openStudioModal()">+ Upload First Style</button>
        </div>`;
      return;
    }

    feed.innerHTML = styles.map(s => {
      const handle = s.creator_handle || "creator";
      const initials = handle.slice(0, 2).toUpperCase();
      const copies = s.copy_count || 0;
      const price = s.coin_price || 15;
      const safeTitle = String(s.title || "Kivuruge Style").replace(/"/g, "&quot;");
      return `
        <article class="style-card">
          <div class="style-card-header">
            <div class="creator-info">
              <div class="avatar-ring"><div class="avatar-inner">${initials}</div></div>
              <div>
                <div class="style-title">${s.title}</div>
                <div class="creator-sub">@${handle} • Founding Creator</div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
                  <span style="font-size:11px;color:#FCD34D;font-weight:700;">
                    Shabiki (<span id="shabiki-count-${s.id}">${s.shabiki_count || 0}</span>)
                  </span>
                  <button type="button" id="shabiki-yes-${s.id}" onclick="setShabiki('${s.id}', true)"
                    style="padding:2px 7px;border-radius:8px;border:1px solid #22C55E;background:rgba(34,197,94,0.12);color:#4ADE80;font-size:11px;font-weight:800;cursor:pointer;"
                    title="Kuwa Shabiki (1 TZS)">
                    ✅
                  </button>
                  <button type="button" id="shabiki-no-${s.id}" onclick="setShabiki('${s.id}', false)"
                    style="padding:2px 7px;border-radius:8px;border:1px solid #EF4444;background:rgba(239,68,68,0.12);color:#F87171;font-size:11px;font-weight:800;cursor:pointer;"
                    title="Ondoka / Si Shabiki">
                    ❌
                  </button>
                </div>
              </div>
            </div>
            <div class="price-tag">🪙 ${price} Coins</div>
          </div>

          <div class="video-stage">
            <span class="video-cat-pill">${s.category || "style"}</span>
            <span style="position:absolute; top:10px; right:10px; z-index:5; background:rgba(0,0,0,0.6); color:#FFB703; font-size:11px; font-weight:800; padding:4px 9px; border-radius:8px; pointer-events:none; border:1px solid rgba(255,183,3,0.4);">kivuruge.co.tz</span>
            ${s.preview_video_url
              ? `<video src="${s.preview_video_url}" controls loop muted playsinline preload="metadata"></video>`
              : `<div style="height:100%;display:grid;place-items:center;color:#71717A;">Preview Processing</div>`}
          </div>

          <div class="style-card-footer">
            <div class="royalty-stat">🔥 <strong>${copies}</strong> Remixes • <strong>${(copies * price).toLocaleString()}</strong> Coins Earned</div>
            <button class="use-style-btn" data-id="${s.id}" data-title="${safeTitle}" data-price="${price}" onclick="openRemixModal(this.dataset.id, this.dataset.title, Number(this.dataset.price))">⚡ Vuruga Hii</button>
          </div>
        </article>
      `;
    }).join("");
  } catch (e) {
    feed.innerHTML = `<div class="hero-card" style="text-align:center;">Connecting to Kivuruge edge...</div>`;
  }
}

async function publishNewStyle() {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }

  const titleEl = document.getElementById("styleTitleInput");
  const categoryEl = document.getElementById("styleCategoryInput");
  const fileInput = document.getElementById("styleVideoInput");
  const msgEl = document.getElementById("studioMsg");

  const title = (titleEl?.value || "").trim();
  const category = (categoryEl?.value || "dance").toLowerCase();
  const file = fileInput?.files?.[0];

  if (!title || !file) {
    if (msgEl) msgEl.textContent = "Please add a title and choose a video.";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Uploading video to Kivuruge...";
    const form = new FormData();
    form.append("title", title);
    form.append("category", category);
    form.append("file", file);

    const res = await fetch(`${API_BASE}/v1/styles/upload-direct`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: form
    });

    if (res.ok) {
      if (msgEl) msgEl.textContent = "Published!";
      if (titleEl) titleEl.value = "";
      if (fileInput) fileInput.value = "";
      closeModal("studioModal");
      loadStyles();
    } else {
      const err = await res.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = `Upload failed (${res.status}): ${err.detail || "Server error"}`;
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Upload error: " + (e.message || "Network error");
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

async function withdrawRoyalties() {
  const token = getToken();
  if (!token) return;
  const coins = Number(document.getElementById("withdrawCoinsInput")?.value || 400);
  const phone = (document.getElementById("withdrawPhoneInput")?.value || "").trim();
  const recipient_name = (document.getElementById("withdrawNameInput")?.value || "").trim();
  const msgEl = document.getElementById("walletMsg");

  try {
    if (msgEl) msgEl.textContent = "Initiating mobile money payout...";
    const res = await fetch(`${API_BASE}/v1/wallet/withdraw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ coins, phone_number: phone, recipient_name })
    });
    const data = await res.json().catch(() => ({}));
    if (msgEl) {
      msgEl.textContent = res.ok
        ? `Payout processing (${data.amount_tzs} TZS)!`
        : (data.detail || "Withdrawal failed.");
    }
    updateUserHeader();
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
    counter.style.color = "#F87171";
    btn.disabled = true;
    btn.style.opacity = "0.5";
  } else {
    counter.style.color = "#4ADE80";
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
          <div style="background:#18181F;padding:10px 13px;border-radius:14px;border:1px solid rgba(255,255,255,0.07);">
            <div style="font-size:11px;color:#F59E0B;font-weight:800;margin-bottom:3px;">${m.sender_name}</div>
            <div style="font-size:14px;color:#FAFAFA;line-height:1.4;word-break:break-word;">${m.body}</div>
          </div>
        `).join("")
      : `<div style="text-align:center;color:#71717A;margin-top:90px;">No messages yet. Drop the first vibe! 🔥</div>`;
    box.scrollTop = box.scrollHeight;
  } catch (e) {}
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
    console.warn(err.detail || "Could not send message.");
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

let activeRemixStyleId = null;
let activeRemixSpeed = "normal";
let activeRemixVibe = "original";
let activeRoastPreset = "";

function openRemixModal(styleId, title, price = 15) {
  activeRemixStyleId = styleId;
  activeRemixSpeed = "normal";
  activeRemixVibe = "original";
  activeRoastPreset = "";

  document.getElementById("remixStyleTitle").textContent = title || "Kivuruge Style";
  document.getElementById("remixPrice").textContent = price;
  document.getElementById("remixStatus").textContent = "";
  document.getElementById("remixResultBox").style.display = "none";

  const waBtn = document.getElementById("whatsapp-share-btn");
  if (waBtn) waBtn.style.display = "none";

  const friendInput = document.getElementById("friend-name-input");
  if (friendInput) friendInput.value = "";

  document.querySelectorAll(".roast-btn").forEach(b => {
    b.classList.remove("active");
    b.style.background = "#27272a";
    b.style.color = "#e4e4e7";
    b.style.borderColor = "#3f3f46";
  });

  document.querySelectorAll(".remix-chip").forEach(b => b.classList.toggle("active", b.dataset.speed === "normal"));
  document.querySelectorAll(".vibe-chip").forEach(b => b.classList.toggle("active", b.dataset.vibe === "original"));

  document.getElementById("remixModal").style.display = "flex";
}

function closeRemixModal() {
  document.getElementById("remixModal").style.display = "none";
}

function selectRemixSpeed(speed, btn) {
  activeRemixSpeed = speed;
  document.querySelectorAll(".remix-chip").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function selectRemixVibe(vibe, btn) {
  activeRemixVibe = vibe;
  document.querySelectorAll(".vibe-chip").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function selectRoastPreset(preset, btn) {
  if (activeRoastPreset === preset) {
    activeRoastPreset = "";
    if (btn) {
      btn.classList.remove("active");
      btn.style.background = "#27272a";
      btn.style.color = "#e4e4e7";
      btn.style.borderColor = "#3f3f46";
    }
    return;
  }

  activeRoastPreset = preset;
  document.querySelectorAll(".roast-btn").forEach(b => {
    b.classList.remove("active");
    b.style.background = "#27272a";
    b.style.color = "#e4e4e7";
    b.style.borderColor = "#3f3f46";
  });
  if (btn) {
    btn.classList.add("active");
    btn.style.background = "#f59e0b";
    btn.style.color = "#000000";
    btn.style.borderColor = "#fbbf24";
  }
}

function showWhatsAppShareButton(data) {
  const waBtn = document.getElementById("whatsapp-share-btn");
  if (!waBtn || !data?.remix_url) return;
  waBtn.style.display = "flex";
  waBtn.onclick = () => {
    const msg = data.share_text || "Angalia hii 😂 nimekuvuruga! Lipiza kisasi hapa: https://kivuruge.co.tz";
    const fullText = `${msg}\n\n${data.remix_url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(fullText)}`, "_blank");
  };
}

async function submitFxRemix() {
  if (!activeRemixStyleId) return;
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const btn = document.getElementById("remixSubmitBtn");

  if (!token) {
    statusEl.textContent = "Ingia kwanza (Login) ili uvuruge hii style.";
    return;
  }

  btn.disabled = true;
  btn.style.opacity = "0.65";
  statusEl.textContent = "⏳ Inavuruga video na FFmpeg... subiri sekunde chache.";

  try {
    const fd = new FormData();
    fd.append("style_id", activeRemixStyleId);
    fd.append("speed", activeRemixSpeed);
    fd.append("vibe", activeRemixVibe);

    const capText = (document.getElementById("remixCaptionInput")?.value || "").trim();
    fd.append("caption", capText);

    const friendName = (document.getElementById("friend-name-input")?.value || "").trim();
    fd.append("friend_name", friendName);
    fd.append("roast_preset", activeRoastPreset);

    const selfieFile = document.getElementById("remixSelfieInput")?.files?.[0];
    if (selfieFile) {
      fd.append("selfie", selfieFile);
      statusEl.textContent = "🤖 AI inabadilisha sura + FFmpeg inaweka watermark... subiri sekunde chache.";
    }

    const resp = await fetch(`${API_BASE}/v1/remixes/fx`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || `Error ${resp.status}`);
    }

    statusEl.textContent = `✅ Imekamilika! Umelipa ${data.coins_spent} Coins (Creator royalty: ${data.creator_royalty} Coins).`;
    window.lastRemixUrl = data.remix_url;
    document.getElementById("remixPreviewVideo").src = data.remix_url;
    document.getElementById("remixDownloadLink").href = data.remix_url;
    document.getElementById("remixResultBox").style.display = "block";
    showWhatsAppShareButton(data);
    updateUserHeader();
  } catch (err) {
    statusEl.textContent = `❌ ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.style.opacity = "1";
  }
}

window.lastRemixUrl = "";

async function postRemixToFeed() {
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const postBtn = document.getElementById("postRemixBtn");
  const videoEl = document.getElementById("remixPreviewVideo");
  const videoUrl = window.lastRemixUrl || (videoEl ? videoEl.src : "");
  const caption = (document.getElementById("remixCaptionInput")?.value || "").trim();

  if (!token) {
    if (statusEl) statusEl.textContent = "Ingia kwanza (Login) ili u-post.";
    return;
  }
  if (!videoUrl) {
    if (statusEl) statusEl.textContent = "Hakuna video ya ku-post. Tengeneza remix kwanza.";
    return;
  }

  if (postBtn) {
    postBtn.disabled = true;
    postBtn.style.opacity = "0.65";
  }
  if (statusEl) statusEl.textContent = "🚀 Inaweka video kwenye Feed...";

  try {
    const fd = new FormData();
    fd.append("style_id", activeRemixStyleId);
    fd.append("remix_url", videoUrl);
    fd.append("caption", caption);
    fd.append("speed", activeRemixSpeed);
    fd.append("vibe", activeRemixVibe);

    const resp = await fetch(`${API_BASE}/v1/remixes/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || `Error ${resp.status}`);
    }

    if (statusEl) statusEl.textContent = "✅ Imeingia kwenye Feed! Inafungua...";
    const capEl = document.getElementById("remixCaptionInput");
    if (capEl) capEl.value = "";
    setTimeout(() => {
      closeRemixModal();
      loadStyles();
    }, 900);
  } catch (err) {
    if (statusEl) statusEl.textContent = `❌ ${err.message}`;
  } finally {
    if (postBtn) {
      postBtn.disabled = false;
      postBtn.style.opacity = "1";
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateUserHeader();
  loadStyles(currentCategory, currentFeedSource);
});

async function setShabiki(styleId, isShabiki) {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }

  const countEl = document.getElementById(`shabiki-count-${styleId}`);
  const yesBtn = document.getElementById(`shabiki-yes-${styleId}`);
  const noBtn = document.getElementById(`shabiki-no-${styleId}`);

  try {
    const fd = new FormData();
    fd.append("is_shabiki", isShabiki ? "true" : "false");

    const res = await fetch(`${API_BASE}/v1/styles/${styleId}/shabiki`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: fd
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn(data.detail || "Shabiki update failed");
      return;
    }

    if (countEl && typeof data.shabiki_count === "number") {
      countEl.textContent = data.shabiki_count;
    }

    if (yesBtn && noBtn) {
      yesBtn.style.background = isShabiki ? "#22C55E" : "rgba(34,197,94,0.12)";
      yesBtn.style.color = isShabiki ? "#09090B" : "#4ADE80";
      noBtn.style.background = !isShabiki ? "#EF4444" : "rgba(239,68,68,0.12)";
      noBtn.style.color = !isShabiki ? "#FFFFFF" : "#F87171";
    }
  } catch (e) {
    console.warn("Shabiki network error:", e);
  }
}
const API_BASE = "https://api.kivuruge.co.tz";
let authMode = "login";
let currentCategory = "all";
let currentFeedSource = "official";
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

function openStudioModal() {
  if (!getToken()) {
    openModal("authModal");
    return;
  }
  openModal("studioModal");
}

function openWalletModal() {
  if (!getToken()) {
    openModal("authModal");
    return;
  }
  updateUserHeader();
  openModal("walletModal");
}

function switchAuthMode(mode) {
  authMode = mode;
  const regFields = document.getElementById("registerFields");
  const tabLogin = document.getElementById("tabLogin");
  const tabRegister = document.getElementById("tabRegister");
  if (regFields) regFields.style.display = mode === "register" ? "block" : "none";
  if (tabLogin) tabLogin.classList.toggle("active", mode === "login");
  if (tabRegister) tabRegister.classList.toggle("active", mode === "register");
}

function switchWalletTab(tab) {
  const topupPane = document.getElementById("walletTopupPane");
  const withdrawPane = document.getElementById("walletWithdrawPane");
  const tabTopup = document.getElementById("tabTopup");
  const tabWithdraw = document.getElementById("tabWithdraw");
  if (topupPane) topupPane.style.display = tab === "topup" ? "block" : "none";
  if (withdrawPane) withdrawPane.style.display = tab === "withdraw" ? "block" : "none";
  if (tabTopup) tabTopup.classList.toggle("active", tab === "topup");
  if (tabWithdraw) tabWithdraw.classList.toggle("active", tab === "withdraw");
}

function pickCoinPack(coins, btn) {
  const input = document.getElementById("topupCoinsInput");
  if (input) input.value = coins;
  document.querySelectorAll(".coin-pack").forEach(el => el.classList.remove("selected"));
  if (btn) btn.classList.add("selected");
}

function selectCategory(cat, btn) {
  document.querySelectorAll(".cat-chip").forEach(el => el.classList.remove("active"));
  if (btn) btn.classList.add("active");
  loadStyles(cat, currentFeedSource);
}

function switchFeedSource(source, btn) {
  currentFeedSource = source;
  document.getElementById("tabOfficialFeed")?.classList.toggle("active", source === "official");
  document.getElementById("tabCommunityFeed")?.classList.toggle("active", source === "community");
  loadStyles(currentCategory, source);
}

async function submitAuth() {
  const phone = (document.getElementById("authPhone")?.value || "").trim();
  const password = (document.getElementById("authPassword")?.value || "").trim();
  const handle = (document.getElementById("authHandle")?.value || "").trim();
  const fullName = (document.getElementById("authFullName")?.value || "").trim();
  const msgEl = document.getElementById("authMsg");

  if (!phone) {
    if (msgEl) msgEl.textContent = "Namba ya simu ni lazima (mf. 255712345678).";
    return;
  }

  const endpoint = authMode === "register" ? "/v1/auth/register" : "/v1/auth/login";
  const body = authMode === "register"
    ? { phone_number: phone, password, handle, full_name: fullName }
    : { phone_number: phone, password };

  try {
    if (msgEl) msgEl.textContent = "Connecting...";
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

    const kvrNum = data.registration_number || data.user?.registration_number;
    if (kvrNum) {
      localStorage.setItem("kivuruge_reg_no", kvrNum);
      const badge = document.getElementById("kvrRegBadge");
      const numEl = document.getElementById("kvrRegNumber");
      if (badge && numEl) {
        numEl.textContent = kvrNum;
        badge.style.display = "block";
      }
    }

    if (msgEl) msgEl.textContent = kvrNum ? `Karibu! Namba yako ni ${kvrNum}` : "";
    setTimeout(() => {
      closeModal("authModal");
      updateUserHeader();
      loadStyles(currentCategory, currentFeedSource);
    }, kvrNum ? 1000 : 100);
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
    const userCoins = data.user_coins ?? 0;
    const creatorTzs = data.creator_available_tzs ?? 0;

    const coinEl = document.getElementById("coinBalance");
    if (coinEl) coinEl.textContent = `${userCoins} Coins`;

    const walletCoins = document.getElementById("walletUserCoins");
    if (walletCoins) walletCoins.textContent = `${userCoins} Coins`;

    const walletTzs = document.getElementById("walletCreatorTzs");
    if (walletTzs) walletTzs.textContent = `${creatorTzs.toLocaleString()} TZS`;

    const savedKvr = data.registration_number || localStorage.getItem("kivuruge_reg_no");
    const joinBtn = document.getElementById("joinBtn");
    if (joinBtn) joinBtn.textContent = savedKvr ? savedKvr : "VIP Member";
  } catch (e) {}
}

async function loadStyles(category = currentCategory, source = currentFeedSource) {
  currentCategory = category;
  currentFeedSource = source;
  const feed = document.getElementById("stylesFeed");
  if (!feed) return;
  try {
    const params = new URLSearchParams();
    if (category && category !== "all") params.set("category", category);
    if (source === "official") params.set("official", "true");
    if (source === "community") params.set("official", "false");

    const qs = params.toString();
    const url = qs
      ? `${API_BASE}/v1/styles/feed?${qs}`
      : `${API_BASE}/v1/styles/feed`;
    const res = await fetch(url);
    if (!res.ok) {
      feed.innerHTML = `<div class="hero-card" style="text-align:center;">Could not load styles yet.</div>`;
      return;
    }
    const data = await res.json();
    const styles = Array.isArray(data) ? data : (data.items || []);
    if (!styles.length) {
      feed.innerHTML = `
        <div class="hero-card" style="text-align:center;padding:28px 18px;">
          <div style="font-size:32px;margin-bottom:8px;">🎬</div>
          <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">Be the First Creator in This Category</h3>
          <p style="font-size:13px;color:#A1A1AA;margin-bottom:14px;">Publish your signature move now and earn 15 Coins every time someone remixes it.</p>
          <button class="btn-primary" onclick="openStudioModal()">+ Upload First Style</button>
        </div>`;
      return;
    }

    feed.innerHTML = styles.map(s => {
      const handle = s.creator_handle || "creator";
      const initials = handle.slice(0, 2).toUpperCase();
      const copies = s.copy_count || 0;
      const price = s.coin_price || 15;
      const safeTitle = String(s.title || "Kivuruge Style").replace(/"/g, "&quot;");
      return `
        <article class="style-card">
          <div class="style-card-header">
            <div class="creator-info">
              <div class="avatar-ring"><div class="avatar-inner">${initials}</div></div>
              <div>
                <div class="style-title">${s.title}</div>
                <div class="creator-sub">@${handle} • Founding Creator</div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
                  <span style="font-size:11px;color:#FCD34D;font-weight:700;">
                    Shabiki (<span id="shabiki-count-${s.id}">${s.shabiki_count || 0}</span>)
                  </span>
                  <button type="button" id="shabiki-yes-${s.id}" onclick="setShabiki('${s.id}', true)"
                    style="padding:2px 7px;border-radius:8px;border:1px solid #22C55E;background:rgba(34,197,94,0.12);color:#4ADE80;font-size:11px;font-weight:800;cursor:pointer;"
                    title="Kuwa Shabiki (1 TZS)">
                    ✅
                  </button>
                  <button type="button" id="shabiki-no-${s.id}" onclick="setShabiki('${s.id}', false)"
                    style="padding:2px 7px;border-radius:8px;border:1px solid #EF4444;background:rgba(239,68,68,0.12);color:#F87171;font-size:11px;font-weight:800;cursor:pointer;"
                    title="Ondoka / Si Shabiki">
                    ❌
                  </button>
                </div>
              </div>
            </div>
            <div class="price-tag">🪙 ${price} Coins</div>
          </div>

          <div class="video-stage">
            <span class="video-cat-pill">${s.category || "style"}</span>
            <span style="position:absolute; top:10px; right:10px; z-index:5; background:rgba(0,0,0,0.6); color:#FFB703; font-size:11px; font-weight:800; padding:4px 9px; border-radius:8px; pointer-events:none; border:1px solid rgba(255,183,3,0.4);">kivuruge.co.tz</span>
            ${s.preview_video_url
              ? `<video src="${s.preview_video_url}" controls loop muted playsinline preload="metadata"></video>`
              : `<div style="height:100%;display:grid;place-items:center;color:#71717A;">Preview Processing</div>`}
          </div>

          <div class="style-card-footer">
            <div class="royalty-stat">🔥 <strong>${copies}</strong> Remixes • <strong>${(copies * price).toLocaleString()}</strong> Coins Earned</div>
            <button class="use-style-btn" data-id="${s.id}" data-title="${safeTitle}" data-price="${price}" onclick="openRemixModal(this.dataset.id, this.dataset.title, Number(this.dataset.price))">⚡ Vuruga Hii</button>
          </div>
        </article>
      `;
    }).join("");
  } catch (e) {
    feed.innerHTML = `<div class="hero-card" style="text-align:center;">Connecting to Kivuruge edge...</div>`;
  }
}

async function publishNewStyle() {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }

  const titleEl = document.getElementById("styleTitleInput");
  const categoryEl = document.getElementById("styleCategoryInput");
  const fileInput = document.getElementById("styleVideoInput");
  const msgEl = document.getElementById("studioMsg");

  const title = (titleEl?.value || "").trim();
  const category = (categoryEl?.value || "dance").toLowerCase();
  const file = fileInput?.files?.[0];

  if (!title || !file) {
    if (msgEl) msgEl.textContent = "Please add a title and choose a video.";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Uploading video to Kivuruge...";
    const form = new FormData();
    form.append("title", title);
    form.append("category", category);
    form.append("file", file);

    const res = await fetch(`${API_BASE}/v1/styles/upload-direct`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: form
    });

    if (res.ok) {
      if (msgEl) msgEl.textContent = "Published!";
      if (titleEl) titleEl.value = "";
      if (fileInput) fileInput.value = "";
      closeModal("studioModal");
      loadStyles();
    } else {
      const err = await res.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = `Upload failed (${res.status}): ${err.detail || "Server error"}`;
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Upload error: " + (e.message || "Network error");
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

async function withdrawRoyalties() {
  const token = getToken();
  if (!token) return;
  const coins = Number(document.getElementById("withdrawCoinsInput")?.value || 400);
  const phone = (document.getElementById("withdrawPhoneInput")?.value || "").trim();
  const recipient_name = (document.getElementById("withdrawNameInput")?.value || "").trim();
  const msgEl = document.getElementById("walletMsg");

  try {
    if (msgEl) msgEl.textContent = "Initiating mobile money payout...";
    const res = await fetch(`${API_BASE}/v1/wallet/withdraw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ coins, phone_number: phone, recipient_name })
    });
    const data = await res.json().catch(() => ({}));
    if (msgEl) {
      msgEl.textContent = res.ok
        ? `Payout processing (${data.amount_tzs} TZS)!`
        : (data.detail || "Withdrawal failed.");
    }
    updateUserHeader();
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
    counter.style.color = "#F87171";
    btn.disabled = true;
    btn.style.opacity = "0.5";
  } else {
    counter.style.color = "#4ADE80";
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
          <div style="background:#18181F;padding:10px 13px;border-radius:14px;border:1px solid rgba(255,255,255,0.07);">
            <div style="font-size:11px;color:#F59E0B;font-weight:800;margin-bottom:3px;">${m.sender_name}</div>
            <div style="font-size:14px;color:#FAFAFA;line-height:1.4;word-break:break-word;">${m.body}</div>
          </div>
        `).join("")
      : `<div style="text-align:center;color:#71717A;margin-top:90px;">No messages yet. Drop the first vibe! 🔥</div>`;
    box.scrollTop = box.scrollHeight;
  } catch (e) {}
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
    console.warn(err.detail || "Could not send message.");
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

let activeRemixStyleId = null;
let activeRemixSpeed = "normal";
let activeRemixVibe = "original";
let activeRoastPreset = "";

function openRemixModal(styleId, title, price = 15) {
  activeRemixStyleId = styleId;
  activeRemixSpeed = "normal";
  activeRemixVibe = "original";
  activeRoastPreset = "";

  document.getElementById("remixStyleTitle").textContent = title || "Kivuruge Style";
  document.getElementById("remixPrice").textContent = price;
  document.getElementById("remixStatus").textContent = "";
  document.getElementById("remixResultBox").style.display = "none";

  const waBtn = document.getElementById("whatsapp-share-btn");
  if (waBtn) waBtn.style.display = "none";

  const friendInput = document.getElementById("friend-name-input");
  if (friendInput) friendInput.value = "";

  document.querySelectorAll(".roast-btn").forEach(b => {
    b.classList.remove("active");
    b.style.background = "#27272a";
    b.style.color = "#e4e4e7";
    b.style.borderColor = "#3f3f46";
  });

  document.querySelectorAll(".remix-chip").forEach(b => b.classList.toggle("active", b.dataset.speed === "normal"));
  document.querySelectorAll(".vibe-chip").forEach(b => b.classList.toggle("active", b.dataset.vibe === "original"));

  document.getElementById("remixModal").style.display = "flex";
}

function closeRemixModal() {
  document.getElementById("remixModal").style.display = "none";
}

function selectRemixSpeed(speed, btn) {
  activeRemixSpeed = speed;
  document.querySelectorAll(".remix-chip").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function selectRemixVibe(vibe, btn) {
  activeRemixVibe = vibe;
  document.querySelectorAll(".vibe-chip").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function selectRoastPreset(preset, btn) {
  if (activeRoastPreset === preset) {
    activeRoastPreset = "";
    if (btn) {
      btn.classList.remove("active");
      btn.style.background = "#27272a";
      btn.style.color = "#e4e4e7";
      btn.style.borderColor = "#3f3f46";
    }
    return;
  }

  activeRoastPreset = preset;
  document.querySelectorAll(".roast-btn").forEach(b => {
    b.classList.remove("active");
    b.style.background = "#27272a";
    b.style.color = "#e4e4e7";
    b.style.borderColor = "#3f3f46";
  });
  if (btn) {
    btn.classList.add("active");
    btn.style.background = "#f59e0b";
    btn.style.color = "#000000";
    btn.style.borderColor = "#fbbf24";
  }
}

function showWhatsAppShareButton(data) {
  const waBtn = document.getElementById("whatsapp-share-btn");
  if (!waBtn || !data?.remix_url) return;
  waBtn.style.display = "flex";
  waBtn.onclick = () => {
    const msg = data.share_text || "Angalia hii 😂 nimekuvuruga! Lipiza kisasi hapa: https://kivuruge.co.tz";
    const fullText = `${msg}\n\n${data.remix_url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(fullText)}`, "_blank");
  };
}

async function submitFxRemix() {
  if (!activeRemixStyleId) return;
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const btn = document.getElementById("remixSubmitBtn");

  if (!token) {
    statusEl.textContent = "Ingia kwanza (Login) ili uvuruge hii style.";
    return;
  }

  btn.disabled = true;
  btn.style.opacity = "0.65";
  statusEl.textContent = "⏳ Inavuruga video na FFmpeg... subiri sekunde chache.";

  try {
    const fd = new FormData();
    fd.append("style_id", activeRemixStyleId);
    fd.append("speed", activeRemixSpeed);
    fd.append("vibe", activeRemixVibe);

    const capText = (document.getElementById("remixCaptionInput")?.value || "").trim();
    fd.append("caption", capText);

    const friendName = (document.getElementById("friend-name-input")?.value || "").trim();
    fd.append("friend_name", friendName);
    fd.append("roast_preset", activeRoastPreset);

    const selfieFile = document.getElementById("remixSelfieInput")?.files?.[0];
    if (selfieFile) {
      fd.append("selfie", selfieFile);
      statusEl.textContent = "🤖 AI inabadilisha sura + FFmpeg inaweka watermark... subiri sekunde chache.";
    }

    const resp = await fetch(`${API_BASE}/v1/remixes/fx`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || `Error ${resp.status}`);
    }

    statusEl.textContent = `✅ Imekamilika! Umelipa ${data.coins_spent} Coins (Creator royalty: ${data.creator_royalty} Coins).`;
    window.lastRemixUrl = data.remix_url;
    document.getElementById("remixPreviewVideo").src = data.remix_url;
    document.getElementById("remixDownloadLink").href = data.remix_url;
    document.getElementById("remixResultBox").style.display = "block";
    showWhatsAppShareButton(data);
    updateUserHeader();
  } catch (err) {
    statusEl.textContent = `❌ ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.style.opacity = "1";
  }
}

window.lastRemixUrl = "";

async function postRemixToFeed() {
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const postBtn = document.getElementById("postRemixBtn");
  const videoEl = document.getElementById("remixPreviewVideo");
  const videoUrl = window.lastRemixUrl || (videoEl ? videoEl.src : "");
  const caption = (document.getElementById("remixCaptionInput")?.value || "").trim();

  if (!token) {
    if (statusEl) statusEl.textContent = "Ingia kwanza (Login) ili u-post.";
    return;
  }
  if (!videoUrl) {
    if (statusEl) statusEl.textContent = "Hakuna video ya ku-post. Tengeneza remix kwanza.";
    return;
  }

  if (postBtn) {
    postBtn.disabled = true;
    postBtn.style.opacity = "0.65";
  }
  if (statusEl) statusEl.textContent = "🚀 Inaweka video kwenye Feed...";

  try {
    const fd = new FormData();
    fd.append("style_id", activeRemixStyleId);
    fd.append("remix_url", videoUrl);
    fd.append("caption", caption);
    fd.append("speed", activeRemixSpeed);
    fd.append("vibe", activeRemixVibe);

    const resp = await fetch(`${API_BASE}/v1/remixes/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || `Error ${resp.status}`);
    }

    if (statusEl) statusEl.textContent = "✅ Imeingia kwenye Feed! Inafungua...";
    const capEl = document.getElementById("remixCaptionInput");
    if (capEl) capEl.value = "";
    setTimeout(() => {
      closeRemixModal();
      loadStyles();
    }, 900);
  } catch (err) {
    if (statusEl) statusEl.textContent = `❌ ${err.message}`;
  } finally {
    if (postBtn) {
      postBtn.disabled = false;
      postBtn.style.opacity = "1";
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateUserHeader();
  loadStyles(currentCategory, currentFeedSource);
});

async function setShabiki(styleId, isShabiki) {
  const token = getToken();
  if (!token) {
    openModal("authModal");
    return;
  }

  const countEl = document.getElementById(`shabiki-count-${styleId}`);
  const yesBtn = document.getElementById(`shabiki-yes-${styleId}`);
  const noBtn = document.getElementById(`shabiki-no-${styleId}`);

  try {
    const fd = new FormData();
    fd.append("is_shabiki", isShabiki ? "true" : "false");

    const res = await fetch(`${API_BASE}/v1/styles/${styleId}/shabiki`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: fd
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn(data.detail || "Shabiki update failed");
      return;
    }

    if (countEl && typeof data.shabiki_count === "number") {
      countEl.textContent = data.shabiki_count;
    }

    if (yesBtn && noBtn) {
      yesBtn.style.background = isShabiki ? "#22C55E" : "rgba(34,197,94,0.12)";
      yesBtn.style.color = isShabiki ? "#09090B" : "#4ADE80";
      noBtn.style.background = !isShabiki ? "#EF4444" : "rgba(239,68,68,0.12)";
      noBtn.style.color = !isShabiki ? "#FFFFFF" : "#F87171";
    }
  } catch (e) {
    console.warn("Shabiki network error:", e);
  }
}
-- 1. Ongeza column ya shabiki_count kwenye style_templates
ALTER TABLE style_templates
ADD COLUMN IF NOT EXISTS shabiki_count INTEGER DEFAULT 0;

-- 2. Jedwali la kuhifadhi nani ni shabiki wa tukio lipi
CREATE TABLE IF NOT EXISTS style_shabiki (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    style_id UUID NOT NULL REFERENCES style_templates(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_shabiki BOOLEAN NOT NULL DEFAULT TRUE,
    fee_tzs NUMERIC(10, 2) DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (style_id, user_id)
);
