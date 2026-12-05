// Point to your live Render API (or https://api.kivuruge.co.tz once CNAME propagates)
const API_BASE = "https://kivuruge-db.onrender.com";

let authToken = localStorage.getItem("kivuruge_token") || "";
let currentHandle = localStorage.getItem("kivuruge_handle") || "";
let selectedStyleId = null;
let selectedPackCoins = 20;

// Normalize Tanzanian phone numbers (0756... -> 255756...)
function normalizeTzPhone(raw) {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) return "255" + digits.slice(1);
  if (digits.startsWith("255")) return digits;
  return digits;
}

function authHeaders() {
  return authToken
    ? { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` }
    : { "Content-Type": "application/json" };
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  if (id === "walletModal" && authToken) refreshBalances();
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

// 1. Register / Login & Claim 30 Welcome Coins
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    full_name: document.getElementById("regName").value,
    handle: document.getElementById("regHandle").value.replace(/\s+/g, "_").toLowerCase(),
    phone_number: normalizeTzPhone(document.getElementById("regPhone").value),
  };

  const res = await fetch(`${API_BASE}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (res.ok) {
    authToken = data.access_token;
    currentHandle = data.handle;
    localStorage.setItem("kivuruge_token", authToken);
    localStorage.setItem("kivuruge_handle", currentHandle);
    document.getElementById("authHeaderBtn").textContent = `@${currentHandle}`;
    document.getElementById("likenessBox").classList.remove("hidden");
    refreshBalances();
  } else {
    alert(data.detail || "Registration failed");
  }
});

// 2. Selfie Likeness Verification (Direct to Cloudflare R2)
async function uploadLikenessSelfie() {
  const file = document.getElementById("selfieInput").files[0];
  if (!file) return alert("Select or snap a selfie first.");

  const presignRes = await fetch(`${API_BASE}/v1/auth/likeness/upload-url`, {
    method: "POST",
    headers: authHeaders(),
  });
  const { upload_url, object_key } = await presignRes.json();

  await fetch(upload_url, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: file,
  });

  await fetch(`${API_BASE}/v1/auth/likeness/confirm?r2_key=${encodeURIComponent(object_key)}`, {
    method: "POST",
    headers: authHeaders(),
  });

  alert("Likeness verified! You can now copy any style.");
  closeModal("authModal");
}

// 3. Load Vertical Style Feed
async function loadFeed(category = "") {
  const container = document.getElementById("feedContainer");
  const url = category ? `${API_BASE}/v1/styles/feed?category=${category}` : `${API_BASE}/v1/styles/feed`;
  const res = await fetch(url);
  const data = await res.json();

  if (!data.items || data.items.length === 0) {
    container.innerHTML = `
      <div class="snap-card flex flex-col items-center justify-center p-8 text-center space-y-4">
        <div class="text-4xl">🔥</div>
        <h2 class="font-black text-lg">Be the First Style Creator</h2>
        <p class="text-xs text-zinc-400">Record your signature dance, laugh, walk, or speech and earn royalties every time someone copies you.</p>
        <button onclick="openModal('studioModal')" class="bg-amber-500 text-zinc-950 font-extrabold px-5 py-2.5 rounded-full text-xs">
          + Upload First Style
        </button>
      </div>`;
    return;
  }

  container.innerHTML = data.items
    .map(
      (item) => `
      <section class="snap-card relative bg-zinc-900 flex flex-col justify-end overflow-hidden border-b border-zinc-800">
        <video src="${item.preview_video_url}" autoplay loop muted playsinline class="absolute inset-0 w-full h-full object-cover"></video>
        <div class="relative z-10 p-5 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <span class="text-[10px] uppercase tracking-wider bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">${item.category}</span>
              <h3 class="font-black text-lg mt-1">${item.title}</h3>
              <p class="text-xs text-zinc-300">Original Style by <span class="text-amber-400 font-bold">@${item.creator_handle}</span> • ${item.copy_count} copies</p>
            </div>
          </div>
          <button onclick="openRemixModal('${item.id}', '${item.title}', ${item.coin_price})"
            class="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black py-3 rounded-xl text-sm shadow-lg">
            Copy This Style (${item.coin_price} Coins)
          </button>
        </div>
      </section>`
    )
    .join("");
}

// 4. Copy Style & Poll AI Render
function openRemixModal(styleId, title, coins) {
  if (!authToken) return openModal("authModal");
  selectedStyleId = styleId;
  document.getElementById("remixModalTitle").textContent = `Copy "${title}"`;
  document.getElementById("startRemixBtn").textContent = `Generate My Video (${coins} Coins)`;
  document.getElementById("remixProgressBox").classList.add("hidden");
  openModal("remixModal");
}

async function submitRemix() {
  const file = document.getElementById("remixPhotoInput").files[0];
  if (!file) return alert("Please pick a photo first.");

  document.getElementById("remixProgressBox").classList.remove("hidden");
  document.getElementById("remixStatusText").textContent = "Uploading photo...";

  const presignRes = await fetch(`${API_BASE}/v1/remixes/source-upload-url`, {
    method: "POST",
    headers: authHeaders(),
  });
  const { upload_url, object_key } = await presignRes.json();

  await fetch(upload_url, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: file,
  });

  document.getElementById("remixStatusText").textContent = "Escrowing Coins & queuing AI...";
  const genRes = await fetch(`${API_BASE}/v1/remixes/generate`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ style_id: selectedStyleId, source_image_r2_key: object_key }),
  });

  const genData = await genRes.json();
  if (!genRes.ok) {
    document.getElementById("remixStatusText").textContent = genData.detail || "Could not start remix.";
    return;
  }

  refreshBalances();
  pollRemixJob(genData.job_id);
}

function pollRemixJob(jobId) {
  const timer = setInterval(async () => {
    const res = await fetch(`${API_BASE}/v1/remixes/${jobId}`, { headers: authHeaders() });
    const job = await res.json();
    document.getElementById("remixStatusText").textContent = `Status: ${job.status.toUpperCase()}...`;

    if (job.status === "completed" && job.final_video_url) {
      clearInterval(timer);
      document.getElementById("remixStatusText").textContent = "Ready! Share your Kivuruge clip:";
      const vid = document.getElementById("remixResultVideo");
      vid.src = job.final_video_url;
      vid.classList.remove("hidden");

      const waBtn = document.getElementById("whatsappShareBtn");
      waBtn.href = `https://wa.me/?text=${encodeURIComponent("Look at my Kivuruge style remix! Try it: " + job.final_video_url)}`;
      waBtn.classList.remove("hidden");
    } else if (job.status === "failed") {
      clearInterval(timer);
      document.getElementById("remixStatusText").textContent = `Render failed (Coins refunded): ${job.error_message || ""}`;
      refreshBalances();
    }
  }, 3000);
}

// 5. Wallet Balances & Snippe Mobile-Money STK Push
async function refreshBalances() {
  if (!authToken) return;
  const res = await fetch(`${API_BASE}/v1/wallet/balances`, { headers: authHeaders() });
  if (!res.ok) return;
  const bal = await res.json();
  document.getElementById("headerCoinBalance").textContent = bal.user_coins;
  document.getElementById("walletSpendable").textContent = `${bal.user_coins} Coins`;
  document.getElementById("walletCreatorTzs").textContent = `${bal.creator_available_tzs.toLocaleString()} TZS`;
}

function selectPack(coins) {
  selectedPackCoins = coins;
  document.querySelectorAll(".pack-btn").forEach((b) => b.classList.replace("border-amber-500", "border-zinc-800"));
  event.currentTarget.classList.replace("border-zinc-800", "border-amber-500");
}

async function triggerSnippeTopup() {
  const phone = normalizeTzPhone(document.getElementById("topupPhone").value);
  if (!phone) return alert("Enter your mobile money number.");

  document.getElementById("topupMsg").textContent = "Sending USSD push to your phone...";
  const res = await fetch(`${API_BASE}/v1/wallet/topup/mobile-money`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ coins: selectedPackCoins, phone_number: phone }),
  });
  const data = await res.json();
  if (res.ok) {
    document.getElementById("topupMsg").textContent = `Check your phone to confirm ${data.amount_tzs} TZS payment!`;
    setTimeout(refreshBalances, 8000);
  } else {
    document.getElementById("topupMsg").textContent = data.detail || "Top-up failed.";
  }
}

// 6. Publish New Style Template (Creator A)
async function publishNewStyle() {
  if (!authToken) return openModal("authModal");
  const title = document.getElementById("styleTitle").value;
  const category = document.getElementById("styleCategory").value;
  const videoFile = document.getElementById("styleVideoInput").files[0];
  if (!title || !videoFile) return alert("Enter a title and select a short reference video.");

  document.getElementById("studioMsg").textContent = "Uploading reference video...";
  const urlRes = await fetch(`${API_BASE}/v1/styles/upload-urls`, {
    method: "POST",
    headers: authHeaders(),
  });
  const urls = await urlRes.json();

  await fetch(urls.preview_video.upload_url, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4" },
    body: videoFile,
  });

  // Upload placeholder rig metadata (replaced by Phase 3 keypoint extractor)
  await fetch(urls.motion_rig.upload_url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source_video_key: urls.preview_video.object_key, category }),
  });

  const pubRes = await fetch(`${API_BASE}/v1/styles`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      title,
      category,
      rig_r2_key: urls.motion_rig.object_key,
      preview_video_url: urls.preview_video.public_cdn_url,
      coin_price: 15,
    }),
  });

  if (pubRes.ok) {
    document.getElementById("studioMsg").textContent = "Style published!";
    closeModal("studioModal");
    loadFeed();
  } else {
    document.getElementById("studioMsg").textContent = "Failed to publish style.";
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
if (currentHandle) {
  document.getElementById("authHeaderBtn").textContent = `@${currentHandle}`;
  refreshBalances();
}
loadFeed();
