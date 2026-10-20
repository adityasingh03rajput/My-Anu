/**
 * InstaGrab Background Service Worker
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log("[InstaGrab] Extension installed & ready.");
});

// Handle individual download requests with custom naming
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "DOWNLOAD_SINGLE_IMAGE") {
    const { url, filename } = message;
    chrome.downloads.download(
      {
        url: url,
        filename: filename || `Instagram_Media_${Date.now()}.jpg`,
        saveAs: false,
        conflictAction: "uniquify"
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error("[InstaGrab] Download failed:", chrome.runtime.lastError);
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, downloadId });
        }
      }
    );
    return true; // async
  }
});
