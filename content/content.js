/**
 * InstaGrab - Instagram DM & Media Downloader Content Script
 * Features:
 * - Smart chat scroll container detection
 * - Active pagination observer & DOM recycling image accumulator
 * - In-page floating widget for easy auto-scroll & 1-click ZIP download
 * - Synchronized with extension popup
 */

(function () {
  // Prevent duplicate execution
  if (window.__INSTAGRAB_INJECTED__) return;
  window.__INSTAGRAB_INJECTED__ = true;

  // Image cache: persists images even if Instagram unmounts them from DOM
  const collectedImages = new Map(); // url -> imageObj
  let isAutoScrolling = false;
  let autoScrollTimer = null;
  let noNewDataCount = 0;
  let lastScrollHeight = 0;
  let minFilterDimension = 80;

  // --- Image Extraction & URL Helpers ---
  function getBestSrcFromSrcset(srcset) {
    if (!srcset) return null;
    try {
      const candidates = srcset.split(",").map((part) => {
        const [url, size] = part.trim().split(/\s+/);
        let width = 0;
        if (size && size.endsWith("w")) {
          width = parseInt(size.replace("w", ""), 10) || 0;
        } else if (size && size.endsWith("x")) {
          width = (parseFloat(size.replace("x", "")) || 1) * 1000;
        }
        return { url, width };
      });
      candidates.sort((a, b) => b.width - a.width);
      if (candidates.length > 0 && candidates[0].url) {
        return candidates[0].url;
      }
    } catch (e) {
      console.warn("[InstaGrab] Error parsing srcset:", e);
    }
    return null;
  }

  function cleanInstagramUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return "";
    let clean = rawUrl.trim().replace(/&amp;/g, "&");
    return clean;
  }

  /**
   * Capture an image element into the persistent collection
   */
  function processImageElement(img) {
    let candidateUrl = "";
    if (img.srcset) {
      candidateUrl = getBestSrcFromSrcset(img.srcset);
    }
    if (!candidateUrl) {
      candidateUrl = img.currentSrc || img.src;
    }
    candidateUrl = cleanInstagramUrl(candidateUrl);

    if (
      !candidateUrl ||
      candidateUrl.startsWith("data:image/svg") ||
      candidateUrl.includes("blank.gif") ||
      candidateUrl.includes("favicon")
    ) {
      return false;
    }

    const naturalW = img.naturalWidth || img.clientWidth || img.width || 0;
    const naturalH = img.naturalHeight || img.clientHeight || img.height || 0;

    // Filter tiny UI icons/emojis
    if (naturalW > 0 && naturalH > 0 && (naturalW < minFilterDimension || naturalH < minFilterDimension)) {
      return false;
    }

    // Skip avatar profile pictures
    const altText = (img.alt || "").toLowerCase();
    const isAvatar =
      altText.includes("profile picture") ||
      altText.includes("'s profile picture") ||
      (naturalW <= 90 && naturalH <= 90 && (img.classList.contains("_aadp") || img.closest('header, nav, [role="tablist"]')));
    if (isAvatar && naturalW < 120) {
      return false;
    }

    if (!collectedImages.has(candidateUrl)) {
      collectedImages.set(candidateUrl, {
        id: `img_${collectedImages.size + 1}`,
        url: candidateUrl,
        width: naturalW,
        height: naturalH,
        alt: img.alt || "Instagram Image",
        timestamp: Date.now()
      });
      updateFloatingWidgetCount();
      return true;
    }
    return false;
  }

  /**
   * Scan entire DOM and accumulate into persistent cache
   */
  function scanCurrentDOM() {
    let newFound = 0;
    const imgElements = document.querySelectorAll("img");
    imgElements.forEach((img) => {
      if (processImageElement(img)) newFound++;
    });

    // Also check background images & picture tags
    const sources = document.querySelectorAll("picture source");
    sources.forEach((source) => {
      if (source.srcset) {
        const bestSrc = cleanInstagramUrl(getBestSrcFromSrcset(source.srcset));
        if (bestSrc && !collectedImages.has(bestSrc)) {
          collectedImages.set(bestSrc, {
            id: `img_${collectedImages.size + 1}`,
            url: bestSrc,
            width: 0,
            height: 0,
            alt: "Instagram Picture Source",
            timestamp: Date.now()
          });
          newFound++;
        }
      }
    });

    return newFound;
  }

  // --- MutationObserver for Live DOM Pagination Capture ---
  const domObserver = new MutationObserver((mutations) => {
    let foundAny = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.tagName === "IMG") {
            if (processImageElement(node)) foundAny = true;
          } else {
            const subImgs = node.querySelectorAll ? node.querySelectorAll("img") : [];
            subImgs.forEach((img) => {
              if (processImageElement(img)) foundAny = true;
            });
          }
        }
      }
    }
    if (foundAny) {
      updateFloatingWidgetCount();
    }
  });

  domObserver.observe(document.body, { childList: true, subtree: true });

  // --- Chat Container Finder ---
  function findChatScrollContainer() {
    // 1. Check if there are images inside messages, and find their scrollable ancestor
    const sampleImg = document.querySelector('div[role="main"] img, div[role="grid"] img, main img');
    if (sampleImg) {
      let parent = sampleImg.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        const hasScroll = style.overflowY === "auto" || style.overflowY === "scroll" || style.overflow === "auto";
        if (hasScroll && parent.scrollHeight > parent.clientHeight + 80) {
          return parent;
        }
        parent = parent.parentElement;
      }
    }

    // 2. Search common Instagram direct chat container selectors
    const candidates = document.querySelectorAll(
      'div[role="grid"], div[style*="overflow-y: scroll"], div[style*="overflow-y: auto"], div[tabindex="0"]'
    );
    for (const el of candidates) {
      if (el.scrollHeight > el.clientHeight + 100 && el.clientHeight > 250) {
        return el;
      }
    }

    // 3. Fallback to main or document scrolling element
    const mainEl = document.querySelector('main, div[role="main"]');
    if (mainEl && mainEl.scrollHeight > mainEl.clientHeight + 100) return mainEl;

    return document.scrollingElement || document.documentElement || document.body;
  }

  // --- Auto-Scroll with Instagram Pagination Engine ---
  function startAutoScroll() {
    if (isAutoScrolling) return;
    isAutoScrolling = true;
    noNewDataCount = 0;
    lastScrollHeight = 0;

    // Scan initial view
    scanCurrentDOM();
    updateFloatingWidgetUI(true);

    const container = findChatScrollContainer();
    const isWindow = container === document.scrollingElement || container === document.documentElement || container === document.body;

    function scrollStep() {
      if (!isAutoScrolling) return;

      const currentScrollHeight = isWindow ? document.body.scrollHeight : container.scrollHeight;
      const currentScrollTop = isWindow ? window.scrollY : container.scrollTop;

      // Scan currently visible & newly mounted images
      const newImagesFound = scanCurrentDOM();

      // Check if we hit the top of history and no more messages are loading
      if (currentScrollTop <= 15) {
        if (currentScrollHeight === lastScrollHeight && newImagesFound === 0) {
          noNewDataCount++;
        } else {
          noNewDataCount = 0;
        }

        // Slight scroll oscillation downwards & up to trigger Instagram scroll listener for earlier messages
        if (isWindow) {
          window.scrollBy({ top: 120, behavior: "instant" });
          setTimeout(() => {
            if (isAutoScrolling) window.scrollBy({ top: -140, behavior: "smooth" });
          }, 300);
        } else {
          container.scrollBy({ top: 120, behavior: "instant" });
          setTimeout(() => {
            if (isAutoScrolling) container.scrollBy({ top: -140, behavior: "smooth" });
          }, 300);
        }

        // If top has been reached for 4 consecutive pagination attempts (no new messages/images)
        if (noNewDataCount >= 5) {
          stopAutoScroll(true); // Reached the beginning
          return;
        }
      } else {
        // Normal scroll up step
        const scrollDelta = 650;
        if (isWindow) {
          window.scrollBy({ top: -scrollDelta, behavior: "smooth" });
        } else {
          container.scrollBy({ top: -scrollDelta, behavior: "smooth" });
        }
        noNewDataCount = 0;
      }

      lastScrollHeight = currentScrollHeight;

      // Delay between scrolls gives Instagram's pagination API time to load & render photos
      autoScrollTimer = setTimeout(scrollStep, 1100);
    }

    scrollStep();
  }

  function stopAutoScroll(reachedBeginning = false) {
    isAutoScrolling = false;
    if (autoScrollTimer) {
      clearTimeout(autoScrollTimer);
      autoScrollTimer = null;
    }
    updateFloatingWidgetUI(false, reachedBeginning);
  }

  // --- Direct In-Page ZIP Downloader ---
  async function downloadCollectedAsZip() {
    const list = Array.from(collectedImages.values());
    if (list.length === 0) {
      alert("No images collected yet. Please scroll the chat or start Auto-Scroll first.");
      return;
    }

    if (typeof JSZip === "undefined") {
      alert("JSZip is loading, please try again in a few seconds.");
      return;
    }

    const zipBtn = document.getElementById("instagrab-btn-zip");
    if (zipBtn) {
      zipBtn.disabled = true;
      zipBtn.textContent = "⏳ Packaging ZIP...";
    }

    try {
      const zip = new JSZip();
      const folder = zip.folder("instagram_chat_images");

      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const padIdx = String(i + 1).padStart(3, "0");
        try {
          const resp = await fetch(item.url, { credentials: "omit" });
          const blob = await resp.blob();
          folder.file(`IG_Chat_${padIdx}.jpg`, blob);
          if (zipBtn) {
            zipBtn.textContent = `⏳ ${i + 1}/${list.length} in ZIP...`;
          }
        } catch (e) {
          console.warn(`[InstaGrab] Image ${i + 1} fetch error:`, e);
        }
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const dateStr = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(zipBlob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `Instagram_Chat_Images_${dateStr}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (zipBtn) {
        zipBtn.disabled = false;
        zipBtn.textContent = "💾 Download ZIP";
      }
    } catch (err) {
      console.error("[InstaGrab] ZIP error:", err);
      alert("Error generating ZIP. Try using the extension popup.");
      if (zipBtn) {
        zipBtn.disabled = false;
        zipBtn.textContent = "💾 Download ZIP";
      }
    }
  }

  // --- On-Page Floating Widget ---
  let floatingWidget = null;

  function createFloatingWidget() {
    if (document.getElementById("instagrab-floating-widget")) return;

    floatingWidget = document.createElement("div");
    floatingWidget.id = "instagrab-floating-widget";
    floatingWidget.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: rgba(15, 17, 26, 0.95);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 16px;
      padding: 12px 16px;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      z-index: 999999;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(225, 48, 108, 0.25);
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 250px;
      transition: all 0.3s ease;
      user-select: none;
    `;

    floatingWidget.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 22px; height: 22px; border-radius: 6px; background: linear-gradient(135deg, #f09433, #dc2743, #bc1888); display: flex; align-items: center; justify-content: center; font-size: 12px;">📸</div>
          <span style="font-weight: 700; font-size: 13px; background: linear-gradient(135deg, #f09433, #dc2743, #bc1888); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">InstaGrab</span>
        </div>
        <div id="instagrab-count-badge" style="background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.1); padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #00f2fe;">
          0 images
        </div>
      </div>

      <div id="instagrab-status-label" style="font-size: 11px; color: #9ca3af;">
        Auto-collecting loaded chat photos
      </div>

      <div style="display: flex; gap: 6px;">
        <button id="instagrab-btn-scroll" style="flex: 1; padding: 7px 10px; background: linear-gradient(135deg, #f09433, #dc2743, #bc1888); border: none; border-radius: 8px; color: #ffffff; font-size: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 4px; box-shadow: 0 4px 12px rgba(225,48,108,0.35);">
          <span>⬆ Auto-Scroll Up</span>
        </button>
        <button id="instagrab-btn-zip" style="flex: 1; padding: 7px 10px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #ffffff; font-size: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 4px;">
          <span>💾 Download ZIP</span>
        </button>
      </div>
    `;

    document.body.appendChild(floatingWidget);

    // Bind widget buttons
    document.getElementById("instagrab-btn-scroll").addEventListener("click", () => {
      if (isAutoScrolling) {
        stopAutoScroll(false);
      } else {
        startAutoScroll();
      }
    });

    document.getElementById("instagrab-btn-zip").addEventListener("click", () => {
      downloadCollectedAsZip();
    });
  }

  function updateFloatingWidgetCount() {
    const badge = document.getElementById("instagrab-count-badge");
    if (badge) {
      badge.textContent = `${collectedImages.size} images`;
    }
  }

  function updateFloatingWidgetUI(active, reachedBeginning = false) {
    const btn = document.getElementById("instagrab-btn-scroll");
    const label = document.getElementById("instagrab-status-label");
    if (!btn || !label) return;

    if (active) {
      btn.style.background = "#e1306c";
      btn.innerHTML = "<span>⏸ Pause Scroll</span>";
      label.textContent = "⏳ Auto-scrolling & paginating chat history...";
      label.style.color = "#00f2fe";
    } else {
      btn.style.background = "linear-gradient(135deg, #f09433, #dc2743, #bc1888)";
      btn.innerHTML = "<span>⬆ Auto-Scroll Up</span>";
      if (reachedBeginning) {
        label.textContent = "🎉 Reached top of chat history!";
        label.style.color = "#10b981";
      } else {
        label.textContent = "Ready - images saved in cache";
        label.style.color = "#9ca3af";
      }
    }
    updateFloatingWidgetCount();
  }

  // --- Message Listener for Chrome Extension Popup ---
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "SCAN_IMAGES") {
      if (request.options && request.options.minWidth !== undefined) {
        minFilterDimension = request.options.minWidth;
      }
      scanCurrentDOM();
      const imageArray = Array.from(collectedImages.values());
      sendResponse({ success: true, count: imageArray.length, images: imageArray, isScrolling: isAutoScrolling });
    } else if (request.action === "START_AUTO_SCROLL") {
      startAutoScroll();
      sendResponse({ success: true, isScrolling: true });
    } else if (request.action === "STOP_AUTO_SCROLL") {
      stopAutoScroll(false);
      sendResponse({ success: true, isScrolling: false });
    } else if (request.action === "GET_SCROLL_STATUS") {
      sendResponse({ isScrolling: isAutoScrolling, count: collectedImages.size });
    } else if (request.action === "CLEAR_CACHE") {
      collectedImages.clear();
      updateFloatingWidgetCount();
      sendResponse({ success: true });
    } else if (request.action === "FETCH_IMAGE_BLOB") {
      fetchImageAsBase64(request.url)
        .then((data) => sendResponse({ success: true, data }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true; // Keep open for async response
    }
  });

  async function fetchImageAsBase64(url) {
    const response = await fetch(url, { credentials: "omit" });
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // Initial setup when on instagram.com
  setTimeout(() => {
    createFloatingWidget();
    scanCurrentDOM();
    updateFloatingWidgetCount();
  }, 1000);
})();
