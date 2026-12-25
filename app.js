// ... existing code ...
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
// ... existing code ...
    const capText = (document.getElementById("remixCaptionInput")?.value || "").trim();
    fd.append("caption", capText);
    const friendName = (document.getElementById("friend-name-input")?.value || "").trim();
    fd.append("friend_name", friendName);
    fd.append("roast_preset", activeRoastPreset);
    const selfieFile = document.getElementById("remixSelfieInput")?.files?.[0];
// ... existing code ...
    window.lastRemixUrl = data.remix_url;  
    document.getElementById("remixPreviewVideo").src = data.remix_url;
    document.getElementById("remixDownloadLink").href = data.remix_url;
    document.getElementById("remixResultBox").style.display = "block";
    showWhatsAppShareButton(data);
    updateUserHeader();
  } catch (err) {
// ... existing code ...
    if (postBtn) {
      postBtn.disabled = false;
      postBtn.style.opacity = "1";
    }
  }
}
