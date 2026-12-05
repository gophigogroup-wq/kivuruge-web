let chatPollTimer = null;

function countWords(text) {
  const cleaned = text.trim().replace(/\s+/g, " ");
  return cleaned ? cleaned.split(" ").length : 0;
}

function updateChatWordCount() {
  const input = document.getElementById("chatInput");
  const counter = document.getElementById("chatWordCounter");
  const btn = document.getElementById("chatSendBtn");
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

  const token = localStorage.getItem("kivuruge_token") || localStorage.getItem("token");
  if (!token) {
    alert("Please click Join first to chat!");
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
