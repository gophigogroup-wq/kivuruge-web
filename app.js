const API_BASE = "https://api.kivuruge.co.tz";
const MIN_TOPUP_TZS = 500;
const SHABIKI_CONSTANT_PRICE_TZS = 20;
 
let authMode = "login"; 
let currentCategory = "all";
let currentFeedSource = "community"; 
let chatPollTimer = null;
window.lastRemixUrl = "";

const BLOCKED_WORDS_JS = [
  "porn", "xxx", "nsfw", "nude", "naked", "sex", "erotic", "hentai",
  "ngono", "uchi", "malaya", "kuma", "mboo", "mkundu", "tombana", "kusagana"
];

function containsBlockedContent(textVal) {
  const lower = String(textVal || "").toLowerCase();
  return BLOCKED_WORDS_JS.some(w => lower.includes(w));
}

function escapeJsAttr(val) {
  return String(val ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, " ");
}

function formatApiError(detail, fallback = "Hitilafu imetokea. Jaribu tena.") {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (typeof detail.message === "string") return detail.message;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map(item => (typeof item === "string" ? item : item?.msg))
      .filter(Boolean);
    return msgs.length ? msgs.join(" | ") : fallback;
  }
  if (typeof detail === "object") {
    try {
      return JSON.stringify(detail);
    } catch (_) {
      return fallback;
    }
  }
  return String(detail);
}

function formatShortfallMessage(currentBalanceTzs, requiredTzs = 4000) {
  const bal = Math.max(0, Number(currentBalanceTzs || 0));
  const req = Math.max(1, Number(requiredTzs || 4000));
  const missing = Math.max(0, req - bal);
  return `Salio lako ni TZS ${bal.toLocaleString()}. Ili kufanikisha huduma yako (TZS ${req.toLocaleString()}), ongeza kiasi cha TZS ${missing.toLocaleString()}.`;
}

function getToken() {
  return localStorage.getItem("kivuruge_token") || localStorage.getItem("token");
}

function requireAuthOrOpenModal() {
  if (!getToken()) {
    openModal("authModal");
    return false;
  }
  return true;
}

function getAdminPassword() {
  return sessionStorage.getItem("kivuruge_admin_pw") || "";
}

function toggleAdminMode() {
  const current = getAdminPassword();
  if (current) {
    sessionStorage.removeItem("kivuruge_admin_pw");
    alert("Umetoka kwenye Admin Delete Mode.");
    loadStyles(currentCategory, currentFeedSource);
    return;
  }
  const pw = prompt("Weka Admin Password ili kuwasha kitufe cha kufuta video:");
  if (!pw) return;
  sessionStorage.setItem("kivuruge_admin_pw", pw.trim());
  alert("Admin Delete Mode imewashwa!");
  loadStyles(currentCategory, currentFeedSource);
}

async function adminDeleteStyle(styleId, title) {
  const pw = getAdminPassword();
  if (!pw) {
    toggleAdminMode();
    return;
  }
  const ok = confirm(`Una uhakika unataka kufuta "${title}" kabisa?`);
  if (!ok) return;

  try {
    const fd = new FormData();
    fd.append("admin_password", pw);

    const res = await fetch(`${API_BASE}/v1/styles/${styleId}`, {
      method: "DELETE",
      headers: { "X-Admin-Password": pw },
      body: fd
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(formatApiError(data.detail, "Imeshindwa kufuta video."));
      return;
    }
    alert("Video imefutwa kikamilifu.");
    loadStyles(currentCategory, currentFeedSource);
  } catch (e) {
    alert("Hitilafu ya mtandao wakati wa kufuta.");
  }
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
  if (!requireAuthOrOpenModal()) return;
  updateStudioSplitPreview();
  openModal("studioModal");
}

function openWalletModal() {
  if (!requireAuthOrOpenModal()) return;
  updateUserHeader();
  openModal("walletModal");
}

function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  if (btn) btn.textContent = show ? "🙈" : "👁️";
}

function toggleForgotPasswordPanel() {
  const panel = document.getElementById("forgotPasswordPanel");
  const msgEl = document.getElementById("authMsg");
  if (!panel) return;
  const isHidden = panel.style.display === "none" || !panel.style.display;
  panel.style.display = isHidden ? "block" : "none";
  if (isHidden) {
    const loginId = (document.getElementById("authLoginId")?.value || "").trim();
    const resetIdEl = document.getElementById("resetIdInput");
    if (resetIdEl && loginId && !resetIdEl.value) {
      resetIdEl.value = loginId;
    }
    if (msgEl) msgEl.textContent = "";
  }
}

function switchAuthMode(mode) {
  authMode = mode;
  const loginFields = document.getElementById("loginFields");
  const regFields = document.getElementById("registerFields");
  const tabLogin = document.getElementById("tabLogin");
  const tabRegister = document.getElementById("tabRegister");
  const msgEl = document.getElementById("authMsg");
  if (loginFields) loginFields.style.display = mode === "login" ? "block" : "none";
  if (regFields) regFields.style.display = mode === "register" ? "block" : "none";
  if (tabLogin) tabLogin.classList.toggle("active", mode === "login");
  if (tabRegister) tabRegister.classList.toggle("active", mode === "register");
  if (msgEl) msgEl.textContent = "";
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

function pickCoinPack(amountTzs, btn) {
  const input = document.getElementById("topupCoinsInput");
  if (input) input.value = amountTzs;
  document.querySelectorAll(".coin-pack").forEach(el => el.classList.remove("selected"));
  if (btn) btn.classList.add("selected");
}

function pickRemixTopup(remixAmount = 4000, btn = null) {
  const targetBtn = btn || document.getElementById("packRemixCost");
  pickCoinPack(remixAmount, targetBtn);
}

function focusCustomTopup(btn = null) {
  const targetBtn = btn || document.getElementById("packCustomAmount");
  document.querySelectorAll(".coin-pack").forEach(el => el.classList.remove("selected"));
  if (targetBtn) targetBtn.classList.add("selected");
  const input = document.getElementById("topupCoinsInput");
  if (input) {
    if (Number(input.value) === 4000) input.value = "";
    input.focus();
  }
}

function syncCustomTopupSelection() {
  const input = document.getElementById("topupCoinsInput");
  const val = Number(input?.value || 0);
  const remixBtn = document.getElementById("packRemixCost");
  const customBtn = document.getElementById("packCustomAmount");
  document.querySelectorAll(".coin-pack").forEach(el => el.classList.remove("selected"));
  if (val === 4000 && remixBtn) {
    remixBtn.classList.add("selected");
  } else if (customBtn) {
    customBtn.classList.add("selected");
  }
}

async function topUpWallet() {
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();
  const amountTzs = Number(document.getElementById("topupCoinsInput")?.value || 0);
  const phone = (document.getElementById("topupPhoneInput")?.value || "").trim();
  const msgEl = document.getElementById("walletMsg");

  if (!amountTzs || amountTzs < MIN_TOPUP_TZS) {
    if (msgEl) msgEl.textContent = `Weka kiasi kuanzia ${MIN_TOPUP_TZS.toLocaleString()} TZS.`;
    return;
  }
  if (!phone) {
    if (msgEl) msgEl.textContent = "Weka namba ya simu (mf. 255712345678).";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Inatuma ombi la malipo la Snippe kwenye simu yako...";
    const res = await fetch(`${API_BASE}/v1/wallet/topup/mobile-money`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ amount_tzs: amountTzs, phone_number: phone })
    });
    const data = await res.json().catch(() => ({}));
    if (msgEl) {
      msgEl.textContent = res.ok
        ? `USSD imetumwa! Thibitisha ${(data.amount_tzs ?? amountTzs).toLocaleString()} TZS kwenye simu yako.`
        : formatApiError(data.detail, "Imeshindwa kutuma ombi la malipo.");
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Hitilafu ya mtandao.";
  }
}

function getVipBadgeLabel(points = 0) {
  const pts = Number(points || 0);
  if (pts >= 5) return "👑 VIP Shabiki";
  if (pts >= 2) return "🔥 Shabiki Moto";
  return "⭐ Shabiki";
}

function renderVipShabikiSlot(styleId, vipFan = null) {
  if (!vipFan || !vipFan.name) {
    return `<div id="vip-shabiki-${styleId}" style="position:absolute;bottom:12px;left:12px;z-index:6;display:none;"></div>`;
  }

  const name = String(vipFan.name).trim();
  const initials = name.slice(0, 2).toUpperCase() || "KV";
  const pts = Number(vipFan.points || 1);
  const badge = vipFan.badge || getVipBadgeLabel(pts);
  const avatarUrl = String(vipFan.avatar_url || "").trim();

  const picHtml = avatarUrl
    ? `<img src="${avatarUrl}" alt="${name}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1.5px solid #FBBF24;flex-shrink:0;" />`
    : `<div style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#FF3B30,#F59E0B);display:grid;place-items:center;font-size:10px;font-weight:800;color:#fff;border:1.5px solid #FDE68A;flex-shrink:0;">${initials}</div>`;

  return `
    <div id="vip-shabiki-${styleId}" style="position:absolute;bottom:12px;left:12px;z-index:6;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;background:rgba(10,10,15,0.82);backdrop-filter:blur(10px);border:1px solid rgba(251,191,36,0.55);box-shadow:0 10px 24px rgba(0,0,0,0.65);max-width:78%;">
      ${picHtml}
      <div style="min-width:0;line-height:1.15;">
        <div style="font-size:9.5px;font-weight:800;color:#FBBF24;white-space:nowrap;">${badge} • ${pts} pts</div>
        <div style="font-size:11px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</div>
      </div>
    </div>
  `;
}

function playClapSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const bursts = [0, 0.11, 0.22];

    bursts.forEach((offset, idx) => {
      const duration = idx === bursts.length - 1 ? 0.22 : 0.12;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < bufferSize; i++) {
        const env = Math.pow(1 - i / bufferSize, 2.2);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.setValueAtTime(1650 + idx * 140, now + offset);
      bandpass.Q.setValueAtTime(1.1, now + offset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.45, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + duration);

      noise.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now + offset);
      noise.stop(now + offset + duration);
    });
  } catch (_) {}
}

function showShabikiCelebration(styleId, data = {}) {
  const existing = document.getElementById("shabiki-celebration-toast");
  if (existing) existing.remove();

  const fanLabel = (data.fan_name || "Tajiri Mp").trim();
  const fanMessage = `${fanLabel} ni shabiki wako`;
  const regNo = (
    data.registration_number ||
    localStorage.getItem("kivuruge_reg_no") ||
    ""
  ).trim();
  const avatarUrl = (
    data.avatar_url ||
    localStorage.getItem("kivuruge_avatar_url") ||
    ""
  ).trim();
  const initials = fanLabel.slice(0, 2).toUpperCase() || "TM";
  const charged = Number(data.fee_charged_tzs ?? SHABIKI_CONSTANT_PRICE_TZS);
  const vipPts = Number(data.vip_fan?.points || 0);

  const subLine = [
    charged > 0 ? `-${charged.toLocaleString()} TZS` : null,
    vipPts > 0 ? `${vipPts} pts` : null,
    regNo || null
  ].filter(Boolean).join(" • ");

  const toast = document.createElement("div");
  toast.id = "shabiki-celebration-toast";
  toast.style.cssText = [
    "position:fixed",
    "top:78px",
    "left:50%",
    "transform:translateX(-50%) scale(0.92)",
    "z-index:99999",
    "display:flex",
    "align-items:center",
    "gap:12px",
    "padding:12px 16px",
    "border-radius:20px",
    "background:linear-gradient(135deg,rgba(24,24,32,0.97),rgba(42,24,10,0.96))",
    "border:1px solid rgba(251,191,36,0.55)",
    "box-shadow:0 20px 50px rgba(0,0,0,0.75)",
    "color:#FAFAFA",
    "max-width:calc(100% - 28px)",
    "transition:transform 0.22s ease,opacity 0.25s ease",
    "opacity:0"
  ].join(";");

  const avatarMarkup = avatarUrl
    ? `<img src="${avatarUrl}" alt="${fanLabel}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid #FBBF24;" />`
    : `<div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#FF3B30,#F59E0B);display:grid;place-items:center;font-weight:800;font-size:15px;color:#fff;border:2px solid #FDE68A;">${initials}</div>`;

  toast.innerHTML = `
    <div style="position:relative;flex-shrink:0;">
      ${avatarMarkup}
      <span style="position:absolute;bottom:-4px;right:-4px;font-size:18px;">👏</span>
    </div>
    <div style="min-width:0;">
      <div style="font-size:13.5px;font-weight:800;color:#FDE68A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        👏 ${fanMessage}
      </div>
      ${subLine ? `<div style="font-size:11.5px;color:#E4E4E7;margin-top:2px;">${subLine}</div>` : ""}
    </div>
    <div style="font-size:20px;flex-shrink:0;">👑</div>
  `;

  document.body.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) scale(1)";
  });

  const btnEl = document.getElementById(`shabiki-yes-${styleId}`);
  if (btnEl) {
    btnEl.style.transform = "scale(1.12)";
    setTimeout(() => {
      btnEl.style.transform = "scale(1)";
    }, 220);
  }

  playClapSound();

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) scale(0.95)";
    setTimeout(() => toast.remove(), 260);
  }, 2400);
}

async function setShabiki(styleId, mode = "true") {
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();
  const isVipClick = String(mode).toLowerCase() === "vip";

  const countEl = document.getElementById(`shabiki-count-${styleId}`);
  const yesBtn = document.getElementById(`shabiki-yes-${styleId}`);
  const vipBtn = document.getElementById(`shabiki-vip-${styleId}`);

  try {
    const fd = new FormData();
    fd.append("is_shabiki", String(mode));

    const res = await fetch(`${API_BASE}/v1/styles/${styleId}/shabiki`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: fd
    });

    if (res.status === 401) {
      localStorage.removeItem("kivuruge_token");
      localStorage.removeItem("token");
      openModal("authModal");
      const msgEl = document.getElementById("authMsg");
      if (msgEl) msgEl.textContent = "Tafadhali ingia tena ili kuendelea kushabikia.";
      return;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detailObj = (data && typeof data.detail === "object") ? data.detail : data;
      if (detailObj && typeof detailObj.current_balance_tzs === "number") {
        alert(
          formatShortfallMessage(
            detailObj.current_balance_tzs,
            detailObj.required_tzs || SHABIKI_CONSTANT_PRICE_TZS
          )
        );
        return;
      }
      alert(formatApiError(data.detail, "Imeshindwa kusasisha Shabiki."));
      return;
    }

    if (countEl && typeof data.shabiki_count === "number") {
      countEl.textContent = data.shabiki_count.toLocaleString();
    }

    if (yesBtn) {
      yesBtn.style.background = "#22C55E";
      yesBtn.style.color = "#09090B";
    }

    if (vipBtn && isVipClick) {
      vipBtn.style.background = "#F59E0B";
      vipBtn.style.color = "#09090B";
      vipBtn.style.transform = "scale(1.12)";
      setTimeout(() => {
        vipBtn.style.transform = "scale(1)";
      }, 220);
    }

    if (data.vip_fan) {
      const slot = document.getElementById(`vip-shabiki-${styleId}`);
      if (slot) {
        slot.outerHTML = renderVipShabikiSlot(styleId, data.vip_fan);
      }
    }

    showShabikiCelebration(styleId, data);
    updateUserHeader();
  } catch (e) {
    alert("Hitilafu ya mtandao wakati wa kuweka Shabiki.");
  }
}
    if (res.status === 401) {
      openModal("authModal");
      return;
    }

    const data = await res.json().catch(() => ({}));
    const res = await fetch(`${API_BASE}/v1/styles/${styleId}/shabiki`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body: fd
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detailObj = (data && typeof data.detail === "object") ? data.detail : data;
      if (detailObj && typeof detailObj.current_balance_tzs === "number") {
        alert(
          formatShortfallMessage(
            detailObj.current_balance_tzs,
            detailObj.required_tzs || SHABIKI_CONSTANT_PRICE_TZS
          )
        );
        return;
      }
      alert(formatApiError(data.detail, "Imeshindwa kusasisha Shabiki."));
      return;
    }

    if (countEl && typeof data.shabiki_count === "number") {
      countEl.textContent = data.shabiki_count.toLocaleString();
    }

    if (yesBtn) {
      yesBtn.style.background = "#22C55E";
      yesBtn.style.color = "#09090B";
    }

    if (vipBtn && isVipClick) {
      vipBtn.style.background = "#F59E0B";
      vipBtn.style.color = "#09090B";
      vipBtn.style.transform = "scale(1.12)";
      setTimeout(() => {
        vipBtn.style.transform = "scale(1)";
      }, 220);
    }

    if (data.vip_fan) {
      const slot = document.getElementById(`vip-shabiki-${styleId}`);
      if (slot) {
        slot.outerHTML = renderVipShabikiSlot(styleId, data.vip_fan);
      }
    }

    showShabikiCelebration(styleId, data);
    updateUserHeader();
  } catch (e) {
    alert("Hitilafu ya mtandao wakati wa kuweka Shabiki.");
  }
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

function getKivurugeShareData(styleId, title, category) {
  const cleanId = encodeURIComponent(styleId || "");
  const shareUrl = `${window.location.origin}/?style=${cleanId}`;
  const cleanTitle = (title || "Trending Video").replace(/\s+/g, " ").trim();
  const tag = category ? ` #${String(category).replace(/[^a-zA-Z0-9]/g, "")}` : " #Kivuruge";
  const message = `🔥 Angalia hii kwenye Kivuruge: "${cleanTitle}"${tag} — Gophigo`;
  return {
    shareUrl,
    message,
    fullShareText: `${message}\n${shareUrl}`,
  };
}

function toggleKvrShareMenu(event, styleId) {
  if (event) {
    event.stopPropagation();
  }
  document.querySelectorAll(".kvr-share-dropdown").forEach((menu) => {
    if (menu.id !== `kvr-share-${styleId}`) {
      menu.style.display = "none";
    }
  });
  const target = document.getElementById(`kvr-share-${styleId}`);
  if (!target) return;
  target.style.display = target.style.display === "flex" ? "none" : "flex";
}

function shareKvrWhatsApp(styleId, title, category) {
  const { fullShareText } = getKivurugeShareData(styleId, title, category);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(fullShareText)}`;
  window.open(waUrl, "_blank", "noopener,noreferrer");
}

function shareKvrFacebook(styleId, title, category) {
  const { shareUrl, message } = getKivurugeShareData(styleId, title, category);
  const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(message)}`;
  window.open(fbUrl, "_blank", "noopener,noreferrer");
}

async function shareKvrInstagram(styleId, title, category) {
  const { fullShareText } = getKivurugeShareData(styleId, title, category);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(fullShareText);
    }
  } catch (_) {}
  window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
  alert("Ujumbe na link vimenakiliwa! Fungua Instagram (Story / DM / Post) na u-paste.");
}

async function copyKvrShareLink(styleId, title, category) {
  const { fullShareText } = getKivurugeShareData(styleId, title, category);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(fullShareText);
      alert("Link imenakiliwa! Sasa unaweza ku-paste kwenye WhatsApp, Facebook au Instagram.");
      return;
    }
  } catch (_) {}
  prompt("Nakili link hii:", fullShareText);
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".kvr-share-wrap")) {
    document.querySelectorAll(".kvr-share-dropdown").forEach((menu) => {
      menu.style.display = "none";
    });
  }
});

async function submitAuth() {
  const msgEl = document.getElementById("authMsg");

  if (authMode === "login") {
    const loginId = (document.getElementById("authLoginId")?.value || "").trim();
    const password = (document.getElementById("authLoginPassword")?.value || "").trim();

    if (!loginId) {
      if (msgEl) msgEl.textContent = "Weka Phone Number au Account Number (mf. KVR-0001).";
      return;
    }
    if (!password) {
      if (msgEl) msgEl.textContent = "Weka password yako.";
      return;
    }

    try {
      if (msgEl) msgEl.textContent = "Inaingia...";
      const res = await fetch(`${API_BASE}/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: loginId,
          identifier: loginId,
          account_number: loginId,
          password
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (msgEl) msgEl.textContent = formatApiError(data.detail, "Imeshindwa kuingia. Hakiki namba/akaunti na password.");
        return;
      }

      const token = data.access_token || data.token;
      if (token) localStorage.setItem("kivuruge_token", token);

      const displayName = data.full_name || data.user?.full_name || data.handle || data.user?.handle || "";
      if (displayName) localStorage.setItem("kivuruge_user_name", displayName);

      const kvrNum = data.registration_number || data.user?.registration_number || "";
      if (kvrNum) {
        localStorage.setItem("kivuruge_reg_no", kvrNum);
        const badge = document.getElementById("kvrRegBadge");
        const numEl = document.getElementById("kvrRegNumber");
        if (badge && numEl) {
          numEl.textContent = kvrNum;
          badge.style.display = "block";
        }
      }

      if (msgEl) msgEl.textContent = "Karibu tena Kivuruge!";
      setTimeout(() => {
        closeModal("authModal");
        updateUserHeader();
        loadStyles(currentCategory, currentFeedSource);
      }, 600);
    } catch (e) {
      if (msgEl) msgEl.textContent = "Hitilafu ya mtandao. Jaribu tena.";
    }
    return;
  }

  const fullName = (document.getElementById("authFullName")?.value || "").trim();
  const phone = (document.getElementById("authPhone")?.value || "").trim();
  const password = (document.getElementById("authPassword")?.value || "").trim();

  if (!fullName) {
    if (msgEl) msgEl.textContent = "Weka Full Name yako.";
    return;
  }
  if (!phone) {
    if (msgEl) msgEl.textContent = "Weka Phone Number yako (mf. 255712345678).";
    return;
  }
  if (!password || password.length < 4) {
    if (msgEl) msgEl.textContent = "Tengeneza password yenye angalau herufi 4.";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Inafungua akaunti...";
    const res = await fetch(`${API_BASE}/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName,
        phone_number: phone,
        password
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (msgEl) msgEl.textContent = formatApiError(data.detail, "Imeshindwa kufungua akaunti.");
      return;
    }

    const token = data.access_token || data.token;
    if (token) localStorage.setItem("kivuruge_token", token);
    localStorage.setItem("kivuruge_user_name", data.full_name || fullName);

    const kvrNum = data.registration_number || data.user?.registration_number || "";
    if (kvrNum) {
      localStorage.setItem("kivuruge_reg_no", kvrNum);
      const badge = document.getElementById("kvrRegBadge");
      const numEl = document.getElementById("kvrRegNumber");
      if (badge && numEl) {
        numEl.textContent = kvrNum;
        badge.style.display = "block";
      }
    }

    if (msgEl) msgEl.textContent = kvrNum ? `Akaunti imefunguliwa! Namba yako: ${kvrNum}` : "Akaunti imefunguliwa!";
    setTimeout(() => {
      closeModal("authModal");
      updateUserHeader();
      loadStyles(currentCategory, currentFeedSource);
    }, 900);
  } catch (e) {
    if (msgEl) msgEl.textContent = "Hitilafu ya mtandao. Jaribu tena.";
  }
}

async function submitResetPassword() {
  const identifier = (document.getElementById("resetIdInput")?.value || "").trim();
  const newPassword = (document.getElementById("resetNewPasswordInput")?.value || "").trim();
  const msgEl = document.getElementById("authMsg");

  if (!identifier) {
    if (msgEl) msgEl.textContent = "Weka Phone Number au Account Number yako.";
    return;
  }
  if (!newPassword || newPassword.length < 4) {
    if (msgEl) msgEl.textContent = "Andika password mpya yenye angalau herufi 4.";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Inabadili nywila...";
    const res = await fetch(`${API_BASE}/v1/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier,
        phone_number: identifier,
        account_number: identifier,
        new_password: newPassword
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (msgEl) msgEl.textContent = formatApiError(data.detail, "Imeshindwa kubadili nywila.");
      return;
    }

    document.getElementById("resetNewPasswordInput").value = "";
    const loginIdEl = document.getElementById("authLoginId");
    if (loginIdEl && !loginIdEl.value) loginIdEl.value = identifier;
    if (msgEl) msgEl.textContent = "✅ Nywila imebadilishwa! Sasa unaweza kuingia.";
  } catch (e) {
    if (msgEl) msgEl.textContent = "Hitilafu ya mtandao.";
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

    const balanceTzs = Number(data.balance_tzs ?? data.user_balance_tzs ?? 0);
    const creatorTzs = Number(data.creator_available_tzs ?? 0);

    const coinEl = document.getElementById("coinBalance");
    if (coinEl) coinEl.textContent = `${balanceTzs.toLocaleString()} TZS`;

    const walletCoins = document.getElementById("walletUserCoins");
    if (walletCoins) walletCoins.textContent = `${balanceTzs.toLocaleString()} TZS`;

    const walletTzs = document.getElementById("walletCreatorTzs");
    if (walletTzs) walletTzs.textContent = `${creatorTzs.toLocaleString()} TZS`;

    const displayName =
      data.full_name ||
      data.user?.full_name ||
      data.handle ||
      data.user?.handle ||
      localStorage.getItem("kivuruge_user_name") ||
      "";

    if (displayName) localStorage.setItem("kivuruge_user_name", displayName);

    const savedKvr = data.registration_number || localStorage.getItem("kivuruge_reg_no") || "";
    if (savedKvr) localStorage.setItem("kivuruge_reg_no", savedKvr);

    const joinBtn = document.getElementById("joinBtn");
    if (joinBtn) {
      const fullLabel = [displayName, savedKvr].filter(Boolean).join(" • ") || "Account";
      joinBtn.title = fullLabel;
      if (savedKvr && displayName) {
        const firstName = displayName.trim().split(/\s+/)[0];
        joinBtn.textContent = `${firstName} • ${savedKvr}`;
      } else if (savedKvr) {
        joinBtn.textContent = savedKvr;
      } else if (displayName) {
        joinBtn.textContent = displayName.trim().split(/\s+/)[0];
      } else {
        joinBtn.textContent = "Account";
      }
    }
  } catch (e) {}
}

async function loadStyles(category = currentCategory, source = currentFeedSource) {
  currentCategory = category;
  currentFeedSource = source;
  document.getElementById("tabOfficialFeed")?.classList.toggle("active", source === "official");
  document.getElementById("tabCommunityFeed")?.classList.toggle("active", source === "community");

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
      feed.innerHTML = `<div class="hero-card" style="text-align:center;">Could not load styles yet (HTTP ${res.status}).</div>`;
      return;
    }
    const data = await res.json();
    const styles = Array.isArray(data) ? data : (data.items || []);
    if (!styles.length) {
      feed.innerHTML = `
        <div class="hero-card" style="text-align:center;padding:28px 18px;">
          <div style="font-size:32px;margin-bottom:8px;">🎬</div>
          <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">Be the First Creator in This Category</h3>
          <p style="font-size:13px;color:#A1A1AA;margin-bottom:14px;">Publish your signature move now and earn royalties every time someone remixes it.</p>
          <button class="btn-primary" onclick="openStudioModal()">+ Upload First Style</button>
        </div>`;
      return;
    }
    const isAdminActive = Boolean(getAdminPassword());

    feed.innerHTML = styles.map(s => {
      const handle = s.creator_handle || "creator";
      const initials = handle.slice(0, 2).toUpperCase();
      const copies = s.copy_count || 0;
      const price = Number(s.price_tzs || s.coin_price || 4000);
      const safeTitleHtml = String(s.title || "Kivuruge Style").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      const safeTitleJs = escapeJsAttr(s.title || "Trending Video");
      const safeCatJs = escapeJsAttr(s.category || "kivuruge");
      const videoUrl = s.preview_video_url || s.remix_url || "";
      const isFan = Boolean(s.user_is_shabiki);

      const yesStyle = isFan
        ? "padding:2px 8px;border-radius:8px;border:1px solid #22C55E;background:#22C55E;color:#09090B;font-size:11px;font-weight:800;cursor:pointer;transition:transform 0.15s ease;"
        : "padding:2px 8px;border-radius:8px;border:1px solid #22C55E;background:rgba(34,197,94,0.12);color:#4ADE80;font-size:11px;font-weight:800;cursor:pointer;transition:transform 0.15s ease;";

      return `
        <article class="style-card">
          <div class="style-card-header">
            <div class="creator-info">
              <div class="avatar-ring"><div class="avatar-inner">${initials}</div></div>
              <div>
                <div class="style-title">${s.title}</div>
                <div class="creator-sub">@${handle} • Founding Creator</div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap;">
                  <span style="font-size:11px;color:#FCD34D;font-weight:700;">
                    Shabiki (<span id="shabiki-count-${s.id}">${s.shabiki_count || 0}</span>)
                  </span>
                  <button type="button" id="shabiki-yes-${s.id}" onclick="setShabiki('${s.id}', 'true')"
                    style="${yesStyle}"
                    title="Kuwa Shabiki (${SHABIKI_CONSTANT_PRICE_TZS} TZS)">
                    🔥 Shabiki
                  </button>
                  <button type="button" id="shabiki-vip-${s.id}" onclick="setShabiki('${s.id}', 'vip')"
                    style="padding:2px 8px;border-radius:8px;border:1px solid #F59E0B;background:rgba(245,158,11,0.16);color:#FCD34D;font-size:11px;font-weight:800;cursor:pointer;transition:transform 0.15s ease;"
                    title="Panda kuwa VIP Shabiki (${SHABIKI_CONSTANT_PRICE_TZS} TZS)">
                    👑 VIP
                  </button>
                </div>
              </div>
            </div>
            <div class="price-tag">${price.toLocaleString()} TZS</div>
          </div>

          <div class="video-stage">
            <span class="video-cat-pill">${s.category || "style"}</span>
            <span style="position:absolute; top:10px; right:10px; z-index:5; background:rgba(0,0,0,0.68); color:#FFB703; font-size:11px; font-weight:800; padding:4px 9px; border-radius:8px; pointer-events:none; border:1px solid rgba(255,183,3,0.45);">kivuruge.co.tz • Gophigo</span>
            ${renderVipShabikiSlot(s.id, s.vip_fan)}
            ${videoUrl
              ? `<video src="${videoUrl}" controls loop muted playsinline preload="metadata"></video>`
              : `<div style="height:100%;display:grid;place-items:center;color:#71717A;">Preview Processing</div>`}
          </div>

          <div class="style-card-footer">
            <div class="royalty-stat">🔥 <strong>${copies}</strong> Remixes</div>
            <div style="display:flex;align-items:center;gap:6px;">
              ${isAdminActive ? `
                <button type="button" onclick="adminDeleteStyle('${s.id}', '${safeTitleJs}')"
                  style="padding:9px 11px;border-radius:12px;border:1px solid rgba(239,68,68,0.5);background:rgba(239,68,68,0.18);color:#F87171;font-size:12px;font-weight:800;cursor:pointer;"
                  title="Futa Video (Admin)">
                  🗑️ Futa
                </button>
              ` : ""}

              <div class="kvr-share-wrap" style="position:relative;display:inline-flex;align-items:center;">
                <button type="button"
                  onclick="toggleKvrShareMenu(event, '${s.id}')"
                  style="padding:9px 11px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#FAFAFA;font-size:12px;font-weight:800;cursor:pointer;">
                  📤 Share
                </button>

                <div id="kvr-share-${s.id}" class="kvr-share-dropdown"
                  onclick="event.stopPropagation()"
                  style="display:none;position:absolute;bottom:44px;right:0;z-index:30;flex-direction:column;gap:6px;min-width:168px;padding:8px;border-radius:14px;background:#14141B;border:1px solid rgba(255,255,255,0.14);box-shadow:0 14px 36px rgba(0,0,0,0.75);">
                  <button type="button" onclick="shareKvrWhatsApp('${s.id}', '${safeTitleJs}', '${safeCatJs}')"
                    style="padding:8px 10px;border-radius:10px;border:none;background:rgba(34,197,94,0.16);color:#4ADE80;font-size:12px;font-weight:700;text-align:left;cursor:pointer;">
                    💬 WhatsApp
                  </button>
                  <button type="button" onclick="shareKvrFacebook('${s.id}', '${safeTitleJs}', '${safeCatJs}')"
                    style="padding:8px 10px;border-radius:10px;border:none;background:rgba(59,130,246,0.16);color:#60A5FA;font-size:12px;font-weight:700;text-align:left;cursor:pointer;">
                    📘 Facebook
                  </button>
                  <button type="button" onclick="shareKvrInstagram('${s.id}', '${safeTitleJs}', '${safeCatJs}')"
                    style="padding:8px 10px;border-radius:10px;border:none;background:rgba(236,72,153,0.16);color:#F472B6;font-size:12px;font-weight:700;text-align:left;cursor:pointer;">
                    📸 Instagram
                  </button>
                  <button type="button" onclick="copyKvrShareLink('${s.id}', '${safeTitleJs}', '${safeCatJs}')"
                    style="padding:8px 10px;border-radius:10px;border:none;background:rgba(245,158,11,0.16);color:#FCD34D;font-size:12px;font-weight:700;text-align:left;cursor:pointer;">
                    🔗 Copy Link
                  </button>
                </div>
              </div>

              <button class="use-style-btn" data-id="${s.id}" data-title="${safeTitleHtml}" data-price="${price}" onclick="openRemixModal(this.dataset.id, this.dataset.title, Number(this.dataset.price))">⚡ Nivuruge</button>
            </div>
          </div>
        </article>
      `;
    }).join("");
    applyLanguage(getCurrentLang());
  } catch (e) {
    feed.innerHTML = `<div class="hero-card" style="text-align:center;">Connecting to Kivuruge edge...</div>`;
  }
}

async function publishNewStyle() {
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();

  const titleEl = document.getElementById("styleTitleInput");
  const categoryEl = document.getElementById("styleCategoryInput");
  const priceEl = document.getElementById("stylePriceInput");
  const fileInput = document.getElementById("styleVideoInput");
  const msgEl = document.getElementById("studioMsg");

  const title = (titleEl?.value || "").trim();
  const category = (categoryEl?.value || "utani").toLowerCase();
  const coinPrice = Number(priceEl?.value ?? 1500);
  const file = fileInput?.files?.[0];

  if (!title || !file) {
    if (msgEl) msgEl.textContent = "Tafadhali weka kichwa cha maudhui na chagua faili.";
    return;
  }

  if (coinPrice !== 0 && (coinPrice < 500 || coinPrice > 20000)) {
    if (msgEl) msgEl.textContent = "Bei lazima iwe kati ya 500 TZS na 20,000 TZS (au 0 TZS).";
    return;
  }

  try {
    if (msgEl) msgEl.textContent = "Uploading video to Kivuruge...";
    const form = new FormData();
    form.append("title", title);
    form.append("category", category);
    form.append("coin_price", String(coinPrice));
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
      loadStyles(currentCategory, "official");
    } else {
      const err = await res.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = `Upload failed (${res.status}): ${formatApiError(err.detail, "Server error")}`;
    }
  } catch (e) {
    if (msgEl) msgEl.textContent = "Upload error: " + (e.message || "Network error");
  }
}

async function withdrawRoyalties() {
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();
  const amountTzs = Number(document.getElementById("withdrawCoinsInput")?.value || 10000);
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
      body: JSON.stringify({ amount_tzs: amountTzs, phone_number: phone, recipient_name })
    });
    const data = await res.json().catch(() => ({}));
    if (msgEl) {
      msgEl.textContent = res.ok
        ? `Payout processing (${Number(data.amount_tzs ?? amountTzs).toLocaleString()} TZS)!`
        : formatApiError(data.detail, "Withdrawal failed.");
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
  if (!requireAuthOrOpenModal()) return;
  const input = document.getElementById("chatInput");
  const words = countWords(input.value);
  if (words === 0 || words > 30) return;

  if (containsBlockedContent(input.value)) {
    alert("Ujumbe umezuiwa: hairuhusiwi kutuma maneno ya ngono au yasiyofaa.");
    return;
  }

  const token = getToken();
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
    console.warn(formatApiError(err.detail, "Could not send message."));
  }
}

function openChatDrawer() {
  if (!requireAuthOrOpenModal()) return;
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

function openRemixModal(styleId, title, price = 4000) {
  if (!requireAuthOrOpenModal()) return;
  const priceTzs = Number(price || 4000);
  activeRemixStyleId = styleId;
  activeRemixSpeed = "normal";
  activeRemixVibe = "original";
  activeRoastPreset = "";

  document.getElementById("remixStyleTitle").textContent = title || "Kivuruge Style";
  const priceEl = document.getElementById("remixPrice");
  if (priceEl) priceEl.textContent = priceTzs.toLocaleString();
  document.getElementById("remixStatus").textContent = "";
  document.getElementById("remixResultBox").style.display = "none";

  const submitBtn = document.getElementById("remixSubmitBtn");
  if (submitBtn) submitBtn.textContent = `⚡ Nivuruge (${priceTzs.toLocaleString()} TZS)`;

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
    const msg = data.share_text || "Angalia hii 😂 nimekuvuruga! (Gophigo • kivuruge.co.tz) Lipiza kisasi hapa: https://www.kivuruge.co.tz";
    const fullText = `${msg}\n\n${data.remix_url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(fullText)}`, "_blank");
  };
}

async function submitFxRemix() {
  if (!activeRemixStyleId) return;
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const btn = document.getElementById("remixSubmitBtn");

  const capText = (document.getElementById("remixCaptionInput")?.value || "").trim();
  const friendName = (document.getElementById("friend-name-input")?.value || "").trim();
  const selfieFile = document.getElementById("remixSelfieInput")?.files?.[0];

  if (
    containsBlockedContent(capText) ||
    containsBlockedContent(friendName) ||
    (selfieFile && containsBlockedContent(selfieFile.name))
  ) {
    statusEl.textContent = "Maudhui yamezuiwa: hairuhusiwi kuweka maudhui ya ngono / yasiyofaa.";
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
    fd.append("caption", capText);
    fd.append("friend_name", friendName);
    fd.append("roast_preset", activeRoastPreset);

    if (selfieFile) {
      fd.append("selfie", selfieFile);
      statusEl.textContent = "🤖 AI inabadilisha sura + FFmpeg inaweka watermark... subiri sekunde chache.";
    }

    const resp = await fetch(`${API_BASE}/v1/remixes/fx`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const detailObj = (data && typeof data.detail === "object") ? data.detail : data;
      if (detailObj && typeof detailObj.current_balance_tzs === "number") {
        throw new Error(formatShortfallMessage(detailObj.current_balance_tzs, detailObj.required_tzs || 4000));
      }
      throw new Error(formatApiError(data.detail, `Error ${resp.status}`));
    }

    const paidTzs = Number(data.amount_tzs ?? 4000);
    statusEl.textContent = `✅ Imekamilika (AI: ${data.ai_status})! Umelipa TZS ${paidTzs.toLocaleString()}.`;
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

async function postRemixToFeed() {
  if (!requireAuthOrOpenModal()) return;
  const token = getToken();
  const statusEl = document.getElementById("remixStatus");
  const postBtn = document.getElementById("postRemixBtn");
  const videoEl = document.getElementById("remixPreviewVideo");
  const videoUrl = window.lastRemixUrl || (videoEl ? videoEl.src : "");
  const caption = (document.getElementById("remixCaptionInput")?.value || "").trim();

  if (!videoUrl) {
    if (statusEl) statusEl.textContent = "Hakuna video ya ku-post. Tengeneza remix kwanza.";
    return;
  }
  if (containsBlockedContent(caption)) {
    if (statusEl) statusEl.textContent = "Maudhui yamezuiwa: hairuhusiwi kuweka maudhui ya ngono / yasiyofaa.";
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
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(formatApiError(data.detail, `Error ${resp.status}`));
    }

    if (statusEl) statusEl.textContent = "✅ Imeingia kwenye Feed! Inafungua...";
    const capEl = document.getElementById("remixCaptionInput");
    if (capEl) capEl.value = "";
    setTimeout(() => {
      closeRemixModal();
      loadStyles(currentCategory, "community");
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

function getCurrentLang() {
  return localStorage.getItem("kivuruge_lang") || "sw";
}

const UI_TEXT = {
  sw: {
    brandSub: "Mtandao wa Vituko & Mitindo",
    badge: "😂 MVURUGE RAFIKI • MATUKIO YA KITAA",
    heroTitle: "Chagua Tukio. Weka Picha ya Rafiki. Mvuruge WhatsApp!",
    heroDesc: "Huhitaji kamera ya studio — lete kituko tu! Chagua tukio rasmi la Kivuruge au pakia lako mwenyewe, badilisha sura kwa AI, na uwachekeshe wenzako papo hapo.",
    challengeLabel: "🏆 Changamoto ya Wiki:",
    challengeText: "\"Nani anacheza vibaya zaidi kwenye harusi huku akijifanya ndiye mwenye sherehe?\"",
    uploadBtn: "+ Pakia Tukio Lako",
    chatBtn: "💬 Live Lounge",
    officialTab: "🎬 Matukio ya Kivuruge",
    communityTab: "🔥 Ya Wanachama",
    createDock: "+ Create",
    useBtn: "⚡ Nivuruge"
  },
  en: {
    brandSub: "AI Comedy & Style Network",
    badge: "😂 ROAST A FRIEND • STREET COMEDY",
    heroTitle: "Pick a Scene. Drop a Friend's Photo. Roast on WhatsApp!",
    heroDesc: "No studio camera needed — just bring the vibe! Pick an official Kivuruge scene or upload your own, swap faces with AI, and make your crew laugh instantly.",
    challengeLabel: "🏆 Weekly Challenge:",
    challengeText: "\"Who dances worst at a wedding while acting like the host of the party?\"",
    uploadBtn: "+ Upload Your Scene",
    chatBtn: "💬 Live Lounge",
    officialTab: "🎬 Kivuruge Official",
    communityTab: "🔥 Community Feed",
    createDock: "+ Create",
    useBtn: "⚡ Remix Now"
  }
};

function applyLanguage(lang = getCurrentLang()) {
  const chosen = UI_TEXT[lang] ? lang : "sw";
  localStorage.setItem("kivuruge_lang", chosen);
  document.documentElement.setAttribute("lang", chosen);
  const t = UI_TEXT[chosen];

  const brandTitleEl = document.querySelector(".brand-title");
  if (brandTitleEl) brandTitleEl.textContent = "KIVURUGE";

  const brandSubEl = document.querySelector(".brand-sub");
  if (brandSubEl && t.brandSub) brandSubEl.textContent = t.brandSub;

  const badgeEl = document.querySelector(".hero-badge");
  const titleEl = document.querySelector(".hero-title");
  const descEl = document.querySelector(".hero-desc");
  const chalLabelEl = document.querySelector(".challenge-banner strong");
  const chalTextEl = document.querySelector(".challenge-banner span");
  const uploadBtnEl = document.querySelector(".hero-cta-row .btn-primary");
  const chatBtnEl = document.querySelector(".hero-cta-row .btn-glass");
  const offTabEl = document.getElementById("tabOfficialFeed");
  const comTabEl = document.getElementById("tabCommunityFeed");
  const createDockEl = document.querySelector(".dock-create");
  const langBtn = document.getElementById("langToggleBtn");

  if (badgeEl) badgeEl.textContent = t.badge;
  if (titleEl) titleEl.textContent = t.heroTitle;
  if (descEl) descEl.textContent = t.heroDesc;
  if (chalLabelEl) chalLabelEl.textContent = t.challengeLabel;
  if (chalTextEl) chalTextEl.textContent = t.challengeText;
  if (uploadBtnEl) uploadBtnEl.textContent = t.uploadBtn;
  if (chatBtnEl) chatBtnEl.textContent = t.chatBtn;
  if (offTabEl) offTabEl.textContent = t.officialTab;
  if (comTabEl) comTabEl.textContent = t.communityTab;
  if (createDockEl) createDockEl.textContent = t.createDock;
  if (langBtn) langBtn.textContent = chosen === "sw" ? "🌍 SW | EN" : "🌍 EN | SW";

  document.querySelectorAll(".use-style-btn").forEach(btn => {
    btn.textContent = t.useBtn;
  });
}

function toggleLanguage() {
  const next = getCurrentLang() === "sw" ? "en" : "sw";
  applyLanguage(next);
}

document.addEventListener("DOMContentLoaded", () => {
  applyLanguage(getCurrentLang());
  if (!getToken()) {
    openModal("authModal");
  } else {
    updateUserHeader();
  }
  loadStyles(currentCategory, currentFeedSource);
});

function updateStudioSplitPreview() {
  const input = document.getElementById("stylePriceInput");
  const box = document.getElementById("studioSplitPreview");
  if (!input || !box) return;

  const raw = Number(input.value || 0);
  if (raw === 0) {
    box.innerHTML = `Maudhui ya Bure (<strong>0 TZS</strong>) → Wewe: <strong>0 TZS</strong> • Kivuruge: <strong>0 TZS</strong>`;
    return;
  }
  if (raw < 500 || raw > 20000) {
    box.innerHTML = `<span style="color:#F87171;">⚠️ Bei ya creator lazima iwe kati ya <strong>500 TZS</strong> na <strong>20,000 TZS</strong> (au 0 TZS kwa bure).</span>`;
    return;
  }

  const creatorShare = Math.floor(raw / 2);
  const platformShare = raw - creatorShare;
  box.innerHTML = `Bei: <strong>${raw.toLocaleString()} TZS</strong> → Wewe (50%): <strong style="color:#4ADE80;">${creatorShare.toLocaleString()} TZS</strong> • Kivuruge (50%): <strong>${platformShare.toLocaleString()} TZS</strong>`;
}

let activeReportRole = "creator";
let activeAdminReportMode = "overall";

function openReportsModal() {
  if (!requireAuthOrOpenModal()) return;
  const savedAdminPw = getAdminPassword();
  const isAdmin = Boolean(savedAdminPw);

  const adminTab = document.getElementById("tabAdminReport");
  if (adminTab) {
    adminTab.style.display = isAdmin ? "" : "none";
  }

  if (!isAdmin && activeReportRole === "admin") {
    activeReportRole = "creator";
    document.getElementById("tabCreatorReport")?.classList.add("active");
    document.getElementById("tabAdminReport")?.classList.remove("active");
    const adminBox = document.getElementById("adminReportControls");
    if (adminBox) adminBox.style.display = "none";
  }

  const pwInput = document.getElementById("reportAdminPwInput");
  if (pwInput && savedAdminPw && !pwInput.value) {
    pwInput.value = savedAdminPw;
  }

  openModal("reportsModal");
  fetchSelectedReport();
}

function switchReportRole(role) {
  if (role === "admin" && !getAdminPassword()) {
    return;
  }
  activeReportRole = role;
  document.getElementById("tabCreatorReport")?.classList.toggle("active", role === "creator");
  document.getElementById("tabAdminReport")?.classList.toggle("active", role === "admin");
  const adminBox = document.getElementById("adminReportControls");
  if (adminBox) adminBox.style.display = role === "admin" ? "block" : "none";
  fetchSelectedReport();
}

function setAdminReportMode(mode, btn) {
  activeAdminReportMode = mode;
  document.getElementById("btnAdminOverall")?.classList.toggle("active", mode === "overall");
  document.getElementById("btnAdminDetailed")?.classList.toggle("active", mode === "detailed");
  if (btn) btn.classList.add("active");
  fetchSelectedReport();
}

async function fetchSelectedReport() {
  const token = getToken();
  const statusEl = document.getElementById("reportStatusMsg");
  const outEl = document.getElementById("reportOutputBox");
  if (!outEl) return;

  const period = document.getElementById("reportPeriodSelect")?.value || "day";
  const fromDate = (document.getElementById("reportFromDate")?.value || "").trim();
  const toDate = (document.getElementById("reportToDate")?.value || "").trim();

  const params = new URLSearchParams({ period });
  if (fromDate) params.set("from_date", fromDate);
  if (toDate) params.set("to_date", toDate);

  if (statusEl) statusEl.textContent = "Inavuta ripoti...";
  outEl.innerHTML = "";

  try {
    if (activeReportRole === "creator") {
      const res = await fetch(`${API_BASE}/v1/reports/creator?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (statusEl) statusEl.textContent = formatApiError(data.detail, "Imeshindwa kuvuta ripoti ya creator.");
        return;
      }

      const s = data.summary || {};
      const c = data.creator || {};
      const dFrom = data.from_date || data.range?.from_date || "Leo";
      const dTo = data.to_date || data.range?.to_date || dFrom;
      if (statusEl) {
        statusEl.textContent = `Kipindi: ${dFrom} hadi ${dTo}`;
      }

      const creatorEarnings = Number(s.creator_earnings_tzs ?? s.royalties_tzs ?? 0);
      const grossSales = Number(s.gross_sales_tzs ?? s.topups_tzs ?? 0);
      const unlocksCount = Number(s.total_unlocks ?? 0);
      const shabikiCount = Number(s.shabiki_count ?? 0);
      const availableWithdraw = Number(c.available_for_withdraw_tzs ?? creatorEarnings);

      const rowsHtml = (data.content_breakdown || []).map(item => `
        <div style="background:#18181F;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:700;color:#fff;">${item.title}</div>
            <div style="font-size:11px;color:#A1A1AA;">Bei: ${Number(item.coin_price || 0).toLocaleString()} TZS • Unlocks: ${item.unlocks || 0}</div>
          </div>
          <div style="font-size:13px;font-weight:800;color:#4ADE80;">+${Number(item.earned_tzs || 0).toLocaleString()} TZS</div>
        </div>
      `).join("") || `<div style="font-size:12px;color:#A1A1AA;text-align:center;padding:10px;">Hakuna mauzo kwenye kipindi hiki.</div>`;

      outEl.innerHTML = `
        <div style="background:#18181F;border:1px solid rgba(245,158,11,0.3);border-radius:16px;padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
          <div><div style="font-size:11px;color:#A1A1AA;">Mapato Yako (50%)</div><div style="font-size:16px;font-weight:800;color:#4ADE80;">${creatorEarnings.toLocaleString()} TZS</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Mauzo Jumla</div><div style="font-size:16px;font-weight:800;color:#FCD34D;">${grossSales.toLocaleString()} TZS</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Unlocks / Shabiki</div><div style="font-size:14px;font-weight:800;">${unlocksCount} / ${shabikiCount}</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Tayari Kutoa</div><div style="font-size:14px;font-weight:800;color:#FBBF24;">${availableWithdraw.toLocaleString()} TZS</div></div>
        </div>
        ${rowsHtml}
      `;
      return;
    }

    const adminPw = (document.getElementById("reportAdminPwInput")?.value || getAdminPassword() || "").trim();
    if (!adminPw) {
      if (statusEl) statusEl.textContent = "Weka Admin Password kwanza ili kuvuta ripoti ya Admin.";
      return;
    }
    sessionStorage.setItem("kivuruge_admin_pw", adminPw);

    const endpoint = activeAdminReportMode === "detailed"
      ? `${API_BASE}/v1/reports/admin/detailed?${params.toString()}`
      : `${API_BASE}/v1/reports/admin/overall?${params.toString()}`;

    const res = await fetch(endpoint, {
      headers: { "X-Admin-Password": adminPw },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (statusEl) statusEl.textContent = formatApiError(data.detail, "Imeshindwa kuvuta ripoti ya Admin.");
      return;
    }

    const aFrom = data.from_date || data.range?.from_date || "Leo";
    const aTo = data.to_date || data.range?.to_date || aFrom;
    if (statusEl) {
      statusEl.textContent = `Admin (${activeAdminReportMode.toUpperCase()}): ${aFrom} hadi ${aTo}`;
    }

    if (activeAdminReportMode === "overall") {
      const ov = data.overall || data.summary || {};
      outEl.innerHTML = `
        <div style="background:#18181F;border:1px solid rgba(245,158,11,0.3);border-radius:16px;padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
          <div><div style="font-size:11px;color:#A1A1AA;">Kivuruge Share (50%)</div><div style="font-size:16px;font-weight:800;color:#4ADE80;">${Number(ov.total_platform_share_tzs ?? ov.total_platform_tzs ?? 0).toLocaleString()} TZS</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Creator Royalties (50%)</div><div style="font-size:16px;font-weight:800;color:#FCD34D;">${Number(ov.total_creator_share_tzs ?? ov.total_creator_tzs ?? 0).toLocaleString()} TZS</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Jumla ya Top Ups</div><div style="font-size:14px;font-weight:800;">${Number(ov.total_topups_tzs || 0).toLocaleString()} TZS</div></div>
          <div><div style="font-size:11px;color:#A1A1AA;">Jumla ya Withdrawals</div><div style="font-size:14px;font-weight:800;color:#F87171;">${Number(ov.total_withdrawals_tzs || 0).toLocaleString()} TZS</div></div>
        </div>
      `;
    } else {
      const txList = data.transactions || [];
      outEl.innerHTML = txList.length
        ? txList.map(tx => `
            <div style="background:#18181F;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:10px 12px;font-size:12px;">
              <div style="display:flex;justify-content:space-between;font-weight:800;color:#FCD34D;">
                <span>${tx.registration_number || tx.handle || "User"} • ${tx.eat_date || ""}</span>
                <span>${Number(tx.amount_tzs || 0).toLocaleString()} TZS</span>
              </div>
              <div style="color:#E4E4E7;margin-top:3px;">${tx.description || tx.bucket}</div>
              <div style="color:#A1A1AA;font-size:11px;margin-top:2px;">Ref: ${tx.reference_code || "-"} • Creator: ${Number(tx.creator_tzs || 0).toLocaleString()} | Platform: ${Number(tx.platform_tzs || 0).toLocaleString()}</div>
            </div>
          `).join("")
        : `<div style="font-size:12px;color:#A1A1AA;text-align:center;padding:10px;">Hakuna miamala ya kina kwenye kipindi hiki.</div>`;
    }
  } catch (e) {
    if (statusEl) statusEl.textContent = "Hitilafu ya mtandao wakati wa kuvuta ripoti.";
  }
}
