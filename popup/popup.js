/**
 * InstaGrab Popup Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  // Elements
  const statusBadge = document.getElementById("statusBadge");
  const statusText = document.getElementById("statusText");
  const totalFoundCount = document.getElementById("totalFoundCount");
  const selectedCount = document.getElementById("selectedCount");
  const rescanBtn = document.getElementById("rescanBtn");
  const sizeFilter = document.getElementById("sizeFilter");
  const autoScrollBtn = document.getElementById("autoScrollBtn");
  const scrollBtnText = document.getElementById("scrollBtnText");
  const downloadZipBtn = document.getElementById("downloadZipBtn");
  const downloadSeparateBtn = document.getElementById("downloadSeparateBtn");
  const selectAllBtn = document.getElementById("selectAllBtn");
  const deselectAllBtn = document.getElementById("deselectAllBtn");
  const progressContainer = document.getElementById("progressContainer");
  const progressBar = document.getElementById("progressBar");
  const progressText = document.getElementById("progressText");
  const progressPercent = document.getElementById("progressPercent");
  const loadingState = document.getElementById("loadingState");
  const emptyState = document.getElementById("emptyState");
  const imageGrid = document.getElementById("imageGrid");

  let allImages = [];
  let selectedImageIds = new Set();
  let currentTab = null;
  let isScrolling = false;
  let autoRescanTimer = null;

  // Initialize
  async function init() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || !tabs[0]) {
      showError("No active tab found.");
      return;
    }
    currentTab = tabs[0];

    // Check if on Instagram
    if (!currentTab.url || !currentTab.url.includes("instagram.com")) {
      setStatus("Not Instagram", "warning");
    } else {
      setStatus("Connected", "ready");
    }

    // Ensure content script is injected
    try {
      await chrome.scripting.executeScript({
        target: { tabId: currentTab.id },
        files: ["content/content.js"]
      });
    } catch (e) {
      // Content script may already be injected via manifest
      console.log("Script inject check:", e);
    }

    // Check scroll status
    checkScrollStatus();

    // Perform initial scan
    await scanImages();
  }

  function setStatus(text, type = "ready") {
    statusText.textContent = text;
    statusBadge.className = `status-badge ${type}`;
  }

  function showError(msg) {
    loadingState.classList.add("hidden");
    imageGrid.classList.add("hidden");
    emptyState.classList.remove("hidden");
    emptyState.querySelector("h3").textContent = "Error";
    emptyState.querySelector("p").textContent = msg;
  }

  // Scan Images from tab
  async function scanImages() {
    loadingState.classList.remove("hidden");
    emptyState.classList.add("hidden");
    imageGrid.classList.add("hidden");
    setStatus("Scanning...", "scanning");

    const minSize = parseInt(sizeFilter.value, 10) || 0;

    try {
      const response = await chrome.tabs.sendMessage(currentTab.id, {
        action: "SCAN_IMAGES",
        options: {
          minWidth: minSize,
          minHeight: minSize,
          skipAvatars: minSize >= 80
        }
      });

      loadingState.classList.add("hidden");
      setStatus("Ready", "ready");

      if (response && response.images && response.images.length > 0) {
        allImages = response.images;
        // Auto select all newly found images
        selectedImageIds = new Set(allImages.map((img) => img.id));
        renderGallery();
      } else {
        allImages = [];
        selectedImageIds.clear();
        emptyState.classList.remove("hidden");
        imageGrid.classList.add("hidden");
        updateCounts();
      }
    } catch (err) {
      console.error("Scan error:", err);
      loadingState.classList.add("hidden");
      showError("Could not connect to Instagram tab. Please refresh the page and try again.");
    }
  }

  // Render Image Cards
  function renderGallery() {
    imageGrid.innerHTML = "";
    emptyState.classList.add("hidden");
    imageGrid.classList.remove("hidden");

    allImages.forEach((item, index) => {
      const card = document.createElement("div");
      const isSelected = selectedImageIds.has(item.id);
      card.className = `img-card ${isSelected ? "selected" : ""}`;
      card.dataset.id = item.id;

      const dimText = item.width && item.height ? `${item.width}×${item.height}` : `HQ`;

      card.innerHTML = `
        <div class="card-checkbox">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <img src="${item.url}" alt="Instagram Image ${index + 1}" loading="lazy" />
        <div class="card-badge">${dimText}</div>
        <div class="card-actions">
          <button class="action-icon-btn btn-open" title="Open Full in New Tab">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
              <polyline points="15 3 21 3 21 9"></polyline>
              <line x1="10" y1="14" x2="21" y2="3"></line>
            </svg>
          </button>
          <button class="action-icon-btn btn-dl" title="Download This Image">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </button>
        </div>
      `;

      // Event: Toggle selection on card click
      card.addEventListener("click", (e) => {
        if (e.target.closest(".action-icon-btn")) return;
        toggleSelect(item.id, card);
      });

      // Event: Open in new tab
      card.querySelector(".btn-open").addEventListener("click", (e) => {
        e.stopPropagation();
        chrome.tabs.create({ url: item.url });
      });

      // Event: Download single image
      card.querySelector(".btn-dl").addEventListener("click", (e) => {
        e.stopPropagation();
        downloadSingle(item.url, `IG_Media_${index + 1}.jpg`);
      });

      imageGrid.appendChild(card);
    });

    updateCounts();
  }

  function toggleSelect(id, cardElement) {
    if (selectedImageIds.has(id)) {
      selectedImageIds.delete(id);
      cardElement.classList.remove("selected");
    } else {
      selectedImageIds.add(id);
      cardElement.classList.add("selected");
    }
    updateCounts();
  }

  function updateCounts() {
    totalFoundCount.textContent = allImages.length;
    selectedCount.textContent = selectedImageIds.size;

    const hasSelection = selectedImageIds.size > 0;
    downloadZipBtn.disabled = !hasSelection;
    downloadSeparateBtn.disabled = !hasSelection;

    downloadZipBtn.querySelector("span").textContent = hasSelection
      ? `Download ${selectedImageIds.size} as ZIP`
      : `Download All as ZIP`;
  }

  // Select All
  selectAllBtn.addEventListener("click", () => {
    selectedImageIds = new Set(allImages.map((img) => img.id));
    document.querySelectorAll(".img-card").forEach((c) => c.classList.add("selected"));
    updateCounts();
  });

  // Deselect All
  deselectAllBtn.addEventListener("click", () => {
    selectedImageIds.clear();
    document.querySelectorAll(".img-card").forEach((c) => c.classList.remove("selected"));
    updateCounts();
  });

  // Filter change
  sizeFilter.addEventListener("change", () => {
    scanImages();
  });

  // Rescan click
  rescanBtn.addEventListener("click", () => {
    scanImages();
  });

  // Clear cache click
  const clearCacheBtn = document.getElementById("clearCacheBtn");
  if (clearCacheBtn) {
    clearCacheBtn.addEventListener("click", async () => {
      try {
        await chrome.tabs.sendMessage(currentTab.id, { action: "CLEAR_CACHE" });
        allImages = [];
        selectedImageIds.clear();
        renderGallery();
        scanImages();
      } catch (e) {}
    });
  }

  // Auto-scroll toggle
  async function checkScrollStatus() {
    try {
      const res = await chrome.tabs.sendMessage(currentTab.id, { action: "GET_SCROLL_STATUS" });
      if (res && res.isScrolling) {
        setScrollingState(true);
      }
    } catch (e) {}
  }

  function setScrollingState(active) {
    isScrolling = active;
    if (active) {
      autoScrollBtn.classList.add("active");
      scrollBtnText.textContent = "Stop Auto-Load";
      // Setup periodic re-scan while scrolling
      if (!autoRescanTimer) {
        autoRescanTimer = setInterval(async () => {
          const minSize = parseInt(sizeFilter.value, 10) || 0;
          try {
            const resp = await chrome.tabs.sendMessage(currentTab.id, {
              action: "SCAN_IMAGES",
              options: { minWidth: minSize, minHeight: minSize }
            });
            if (resp && resp.images && resp.images.length !== allImages.length) {
              allImages = resp.images;
              // Add any newly found images to selected set
              allImages.forEach((img) => selectedImageIds.add(img.id));
              renderGallery();
            }
          } catch (e) {}
        }, 2000);
      }
    } else {
      autoScrollBtn.classList.remove("active");
      scrollBtnText.textContent = "Auto-Load History";
      if (autoRescanTimer) {
        clearInterval(autoRescanTimer);
        autoRescanTimer = null;
      }
    }
  }

  autoScrollBtn.addEventListener("click", async () => {
    if (!isScrolling) {
      await chrome.tabs.sendMessage(currentTab.id, { action: "START_AUTO_SCROLL", direction: "up", speed: 1200 });
      setScrollingState(true);
    } else {
      await chrome.tabs.sendMessage(currentTab.id, { action: "STOP_AUTO_SCROLL" });
      setScrollingState(false);
      scanImages();
    }
  });

  // Download Single Helper
  function downloadSingle(url, filename) {
    chrome.runtime.sendMessage({
      action: "DOWNLOAD_SINGLE_IMAGE",
      url: url,
      filename: filename
    });
  }

  // Download Separate Images sequentially
  downloadSeparateBtn.addEventListener("click", () => {
    const selected = allImages.filter((img) => selectedImageIds.has(img.id));
    if (selected.length === 0) return;

    selected.forEach((img, idx) => {
      const padNum = String(idx + 1).padStart(3, "0");
      downloadSingle(img.url, `IG_Media_${padNum}.jpg`);
    });
  });

  // Helper: Fetch image data via Content Script to bypass CORS
  async function fetchImageData(url) {
    try {
      const res = await chrome.tabs.sendMessage(currentTab.id, {
        action: "FETCH_IMAGE_BLOB",
        url: url
      });
      if (res && res.success && res.data) {
        // Base64 Data URL to Uint8Array/Binary
        const base64Data = res.data.split(",")[1];
        return base64Data;
      }
    } catch (e) {
      console.warn("Content fetch failed, falling back to direct fetch:", e);
    }

    // Direct fetch fallback
    const directResp = await fetch(url);
    const blob = await directResp.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result.split(",")[1];
        resolve(base64);
      };
      reader.readAsDataURL(blob);
    });
  }

  // Download Selected as ZIP
  downloadZipBtn.addEventListener("click", async () => {
    const selected = allImages.filter((img) => selectedImageIds.has(img.id));
    if (selected.length === 0) return;

    if (typeof JSZip === "undefined") {
      alert("ZIP library is loading, please try again in a moment.");
      return;
    }

    downloadZipBtn.disabled = true;
    progressContainer.classList.remove("hidden");
    progressBar.style.width = "0%";
    progressPercent.textContent = "0%";
    progressText.textContent = `Fetching 0/${selected.length} images...`;

    const zip = new JSZip();
    const folder = zip.folder("instagram_chat_images");

    let completed = 0;
    const total = selected.length;

    for (let i = 0; i < total; i++) {
      const item = selected[i];
      const indexStr = String(i + 1).padStart(3, "0");
      const filename = `IG_Chat_${indexStr}.jpg`;

      try {
        const base64Data = await fetchImageData(item.url);
        if (base64Data) {
          folder.file(filename, base64Data, { base64: true });
        }
      } catch (err) {
        console.error(`Failed to fetch image ${i + 1}:`, err);
      }

      completed++;
      const percent = Math.round((completed / total) * 80); // First 80% is fetching
      progressBar.style.width = `${percent}%`;
      progressPercent.textContent = `${percent}%`;
      progressText.textContent = `Downloaded ${completed}/${total} images...`;
    }

    progressText.textContent = "Compressing ZIP archive...";
    progressBar.style.width = "90%";
    progressPercent.textContent = "90%";

    try {
      const zipContent = await zip.generateAsync({ type: "blob" });
      progressBar.style.width = "100%";
      progressPercent.textContent = "100%";
      progressText.textContent = "Done! Saving ZIP...";

      // Trigger download
      const dateStr = new Date().toISOString().slice(0, 10);
      const zipName = `Instagram_Chat_Images_${dateStr}.zip`;
      const blobUrl = URL.createObjectURL(zipContent);

      chrome.downloads.download(
        {
          url: blobUrl,
          filename: zipName,
          saveAs: true
        },
        () => {
          setTimeout(() => {
            progressContainer.classList.add("hidden");
            downloadZipBtn.disabled = false;
            URL.revokeObjectURL(blobUrl);
          }, 2000);
        }
      );
    } catch (zipErr) {
      console.error("ZIP Generation error:", zipErr);
      progressText.textContent = "ZIP Error. Try downloading individually.";
      downloadZipBtn.disabled = false;
    }
  });

  // Start extension initialization
  init();
});
