# InstaGrab - Instagram DM & Media Downloader (with Auto-Scroll & Virtualized Pagination Support)

A Chrome extension built to automatically scroll Instagram chats/groups, paginate through message history, continuously collect images (even when Instagram unmounts them from the DOM to save memory), and download them all in one click (ZIP or individual).

---

## ⚡ How It Handles Instagram's Pagination & DOM Virtualization

Instagram uses **virtual DOM recycling and pagination**:
1. When scrolling up in a chat, Instagram fetches earlier messages in batches.
2. When the chat gets long, Instagram automatically unmounts/destroys older DOM elements from memory.
3. **InstaGrab solves this** by running an active **DOM Image Accumulator** (`MutationObserver` + Cache) in the background. Every image that is rendered at any point during your scroll session is **permanently captured and preserved in the collector cache**, ensuring 0 lost images when you download!

---

## 🚀 How to Install / Reload in Chrome

1. Open **Google Chrome** (or Brave / Edge / Opera).
2. Go to `chrome://extensions/` in your browser address bar.
3. Enable **Developer mode** toggle in the top-right corner.
4. If you already loaded it, click the **🔄 Reload** icon on the InstaGrab extension card.  
   *(If not loaded yet, click **Load unpacked** and select `D:\pahi`)*.

---

## 📸 How to Use

### Method 1: On-Page Floating Widget (Easiest)
1. Open your Instagram DM chat or group (`instagram.com/direct/t/...`).
2. You will see the sleek **InstaGrab floating widget** in the bottom-right corner of the Instagram page.
3. Click **⬆ Auto-Scroll Up**:
   - It will automatically scroll up through history.
   - It triggers Instagram's pagination API batch after batch.
   - You can watch the live image count increase (`📸 45 images`, `📸 82 images`...).
   - It automatically detects when you reach the top of the chat history!
4. Click **💾 Download ZIP** right from the on-page widget to download everything at once.

### Method 2: Extension Toolbar Popup
1. Click the **InstaGrab icon** in the Chrome toolbar.
2. Preview all captured images in the responsive thumbnail gallery with resolution badges (`1080×1350`).
3. Click **Download All as ZIP** or **Save Individually**.
4. Use the **Reset** button anytime you switch chats to clear the collection cache.

---

## ✨ Full Feature List
- 🔄 **Smart Auto-Scroller with Pagination Detection**: Smoothly scrolls up, handles API loading delays, and auto-stops at the top of chat history.
- 📦 **Recycled DOM Protection**: Stores every image seen in memory so Instagram's DOM unmounting never loses your photos.
- 🎯 **High-Res Resolver**: Extracts the largest available image from Instagram `srcset` sources.
- 🗜️ **Built-in ZIP Archiver**: Instant `.zip` archive packaging with progress indicator.
- 🧹 **Avatar & Icon Filter**: Automatically filters out small avatars, stickers, and UI elements.
