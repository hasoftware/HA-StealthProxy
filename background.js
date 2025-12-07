// ===== HA-StealthProxy — background.js (clean + auto auth fixed) =====

// --- Storage keys (unified) ---
const K = {
  enabled: 'proxyEnabled',
  cfg: 'proxyConfig',
  lastGeo: 'lastGeo',
  sites: 'sites',
  proxyWorking: 'proxyWorking' // Track if proxy is actually working
};

// --- Proxy Status Tracking ---
let proxyWorking = false;
let blockListener = null;

// --- AUTH AUTO FIX — KHÔNG BAO GIỜ BỊ CHROME HỎI USER/PASS ---
let authListener = null;

async function enableAuthAuto(cfg) {
  if (!cfg.username || !cfg.password) return;

  // xóa listener cũ nếu có
  if (authListener) {
    try { chrome.webRequest.onAuthRequired.removeListener(authListener); } catch(e) {}
  }

  authListener = (details, callback) => {
    callback({
      authCredentials: {
        username: cfg.username,
        password: cfg.password
      }
    });
  };

  chrome.webRequest.onAuthRequired.addListener(
    authListener,
    { urls: ["<all_urls>"] },
    ["blocking"]
  );
}

async function disableAuthAuto() {
  if (authListener) {
    try { chrome.webRequest.onAuthRequired.removeListener(authListener); } catch(e) {}
    authListener = null;
  }
}

// --- Block Internet when proxy is not working ---
function enableBlocking() {
  if (blockListener) return; // Already enabled
  
  blockListener = (details) => {
    // Allow extension's own requests và internal Chrome requests
    const url = details.url.toLowerCase();
    if (url.startsWith('chrome-extension://') || 
        url.startsWith('chrome://') ||
        url.startsWith('chrome-search://') ||
        url.includes('ipwho.is') ||
        url.includes('api.ipify.org') ||
        url.includes('google.com/generate_204') ||
        url.includes('whoer.net')) {
      return {}; // Allow
    }
    
    // Block all other requests
    console.log('[HA-StealthProxy] Blocking request:', details.url);
    return { cancel: true };
  };
  
  chrome.webRequest.onBeforeRequest.addListener(
    blockListener,
    { urls: ["<all_urls>"] },
    ["blocking"]
  );
  
  console.log('[HA-StealthProxy] Internet blocking enabled - Proxy không hoạt động');
}

function disableBlocking() {
  if (blockListener) {
    try {
      chrome.webRequest.onBeforeRequest.removeListener(blockListener);
      console.log('[HA-StealthProxy] Internet blocking disabled');
    } catch(e) {
      console.error("Failed to remove block listener:", e);
    }
    blockListener = null;
  }
}

// --- Test Proxy Connection ---
async function testProxyConnection(cfg) {
  if (!cfg) return false;
  
  // For PAC mode, we can't easily test without making actual requests
  // So we'll test by making a request and checking if it goes through proxy
  if (cfg.mode === "pac") {
    // For PAC, we assume it works initially and will be tested on actual usage
    // If requests fail, blocking will be enabled
    return true;
  }
  
  try {
    // Test proxy by trying to connect through it
    // Use a simple test endpoint that should work if proxy is functional
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
    
    try {
      // Try to fetch through proxy
      // This request will use the proxy settings we just applied
      const response = await fetch("https://www.google.com/generate_204", {
        cache: "no-store",
        signal: controller.signal,
        mode: "no-cors",
        redirect: "manual"
      });
      clearTimeout(timeoutId);
      
      // If we get any response (even error), proxy connection is working
      return true;
    } catch (e) {
      clearTimeout(timeoutId);
      
      // Check error type
      if (e.name === 'AbortError') {
        // Timeout - proxy might not be responding
        console.warn('[HA-StealthProxy] Proxy test timeout - proxy might not be working');
        return false;
      }
      
      // Other errors might indicate proxy is not working
      console.warn('[HA-StealthProxy] Proxy test failed:', e.message);
      return false;
    }
  } catch (e) {
    console.error("[HA-StealthProxy] Proxy test error:", e);
    return false;
  }
}



// --- Apply Proxy Settings ---
async function applyProxy(cfg) {
  if (!cfg) return;

  try {
    if (cfg.mode === "pac") {
      if (!cfg.pacRules || cfg.pacRules.trim() === "") {
        throw new Error("PAC Rules không được để trống");
      }
      
      // Validate PAC script syntax
      try {
        // Test if PAC script is valid JavaScript
        new Function(cfg.pacRules);
      } catch (e) {
        throw new Error("PAC Rules không hợp lệ: " + e.message);
      }
      
      await chrome.proxy.settings.set({
        value: { 
          mode: "pac_script", 
          pacScript: { data: cfg.pacRules }
        },
        scope: "regular"
      });
    } else {
      // Fixed server mode
      if (!cfg.host || !cfg.port) {
        throw new Error("Host và Port không được để trống");
      }
      
      await chrome.proxy.settings.set({
        value: {
          mode: "fixed_servers",
          rules: {
            singleProxy: {
              scheme: cfg.type || "http",
              host: cfg.host.trim(),
              port: parseInt(cfg.port) || 80
            }
            // Note: Chrome sẽ tự động fallback về DIRECT nếu proxy không hoạt động
            // Đây là behavior mặc định của Chrome để đảm bảo người dùng vẫn có thể truy cập internet
          }
        },
        scope: "regular"
      });
    }

    // gọi auth mới (đã sửa)
    await enableAuthAuto(cfg);
    
    return { success: true };
  } catch (error) {
    console.error("Failed to apply proxy:", error);
    // Clear proxy on error
    await clearProxy();
    throw error;
  }
}

async function clearProxy() {
  chrome.proxy.settings.clear({ scope: "regular" });
  await disableAuthAuto();
}



// --- Target sites (FB/IG only) ---
function isTargetUrl(url) {
  try {
    const u = new URL(url);
    return [
      "facebook.com","www.facebook.com","m.facebook.com",
      "instagram.com","www.instagram.com",
      "accountscenter.facebook.com"
    ].includes(u.hostname);
  } catch (e) { return false; }
}



// --- DevTools Protocol: Geolocation override ---
// Strategy: Attach → Set Geo → Detach immediately to minimize warning visibility
// Geo override persists even after detach, but we re-apply on tab updates for reliability
async function attachAndSetGeo(tabId, { lat, lon, accuracy }) {
  let wasAttached = false;
  
  try {
    // Attach debugger (ignore error if already attached)
    await chrome.debugger.attach({ tabId }, "1.3");
    wasAttached = true;
  } catch(e) {
    // Tab might already be attached, try to set geo anyway
    if (e.message && !e.message.includes("Another debugger")) {
      console.log(`Debugger attach warning for tab ${tabId}:`, e.message);
    }
  }
  
  try {
    await chrome.debugger.sendCommand(
      { tabId }, "Emulation.setGeolocationOverride",
      { latitude: lat, longitude: lon, accuracy: accuracy ?? 100 }
    );
    console.log(`Geo override applied to tab ${tabId}: ${lat}, ${lon}`);
  } catch(e) {
    console.error(`Failed to set geo override for tab ${tabId}:`, e.message);
  }
  
  // Detach immediately after setting geo to minimize warning visibility
  // Geo override should persist even after detach
  if (wasAttached) {
    try {
      // Small delay to ensure geo is set before detaching
      await new Promise(resolve => setTimeout(resolve, 100));
      await chrome.debugger.detach({ tabId });
    } catch(e) {
      // Ignore detach errors
    }
  }
}

async function clearGeoForTab(tabId) {
  try {
    // Attach if needed to clear geo override
    await chrome.debugger.attach({ tabId }, "1.3");
    await chrome.debugger.sendCommand({ tabId }, "Emulation.clearGeolocationOverride");
    await chrome.debugger.detach({ tabId });
  } catch(e) {
    // Ignore errors (tab might not be attached or already cleared)
  }
}



// --- Action icon ---
async function setIcon(state) {
  let path;
  let badgeText = "";
  let badgeColor = "";
  
  // Sử dụng LOGO-Main.png cho tất cả các trạng thái
  path = {16:"icons/LOGO-Main.png",32:"icons/LOGO-Main.png",48:"icons/LOGO-Main.png",128:"icons/LOGO-Main.png"};
  
  if (state === "on") {
    badgeText = "ON";
    badgeColor = "#31a24c"; // Green
  } else if (state === "off") {
    badgeText = "OFF";
    badgeColor = "#e02c4f"; // Red
  } else {
    badgeText = "";
  }
  
  chrome.action.setIcon({ path });
  
  // Set badge để hiển thị trạng thái rõ ràng hơn
  if (badgeText) {
    chrome.action.setBadgeText({ text: badgeText });
    chrome.action.setBadgeBackgroundColor({ color: badgeColor });
  } else {
    chrome.action.setBadgeText({ text: "" });
  }
}

// --- Sync icon với trạng thái hiện tại ---
async function syncIconState() {
  const st = await chrome.storage.local.get([K.enabled]);
  await setIcon(st[K.enabled] ? "on" : "off");
}



// --- Ping (Google 204) ---
async function pingTest() {
  const start = Date.now();
  try {
    await fetch("https://www.google.com/generate_204", { cache: "no-store", mode: "no-cors" });
    return Date.now() - start;
  } catch (e) { return -1; }
}



// --- Geo by host/IP ---
async function geolocateByHost(hostOrIp) {
  const url = `https://ipwho.is/${encodeURIComponent(hostOrIp)}?fields=latitude,longitude,country_code,timezone`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data && (data.latitude || data.longitude)) {
      // Tính timezone từ longitude (ước tính nếu API không trả về)
      let timezone = data.timezone || null;
      if (!timezone && data.longitude) {
        const timezoneOffset = Math.round(data.longitude / 15);
        timezone = `GMT${timezoneOffset >= 0 ? '+' : ''}${timezoneOffset}`;
      }

      // Map country code to language
      const countryToLang = {
        'US': 'en-US', 'GB': 'en-GB', 'CA': 'en-CA', 'AU': 'en-AU',
        'VN': 'vi-VN', 'TH': 'th-TH', 'ID': 'id-ID', 'MY': 'ms-MY',
        'SG': 'en-SG', 'PH': 'en-PH', 'JP': 'ja-JP', 'KR': 'ko-KR',
        'CN': 'zh-CN', 'TW': 'zh-TW', 'HK': 'zh-HK',
        'DE': 'de-DE', 'FR': 'fr-FR', 'ES': 'es-ES', 'IT': 'it-IT',
        'BR': 'pt-BR', 'PT': 'pt-PT', 'RU': 'ru-RU', 'IN': 'en-IN'
      };
      const language = countryToLang[data.country_code] || 'en-US';

      return {
        lat: data.latitude,
        lon: data.longitude,
        accuracy: 100,
        countryCode: data.country_code || null,
        timezone: timezone,
        language: language
      };
    }
  } catch(e) {}

  // fallback: Bangkok
  return { 
    lat: 13.7563, 
    lon: 100.5018, 
    accuracy: 150, 
    countryCode: "TH",
    timezone: "GMT+7",
    language: "th-TH"
  };
}



// --- Track sites ---
async function addSiteIfEnabled(url) {
  try {
    const st = await chrome.storage.local.get([K.enabled, K.sites]);
    if (!st[K.enabled]) return;
    const host = new URL(url).hostname;
    const set = new Set(st[K.sites] || []);
    set.add(host);
    const list = Array.from(set).slice(-200);
    await chrome.storage.local.set({ [K.sites]: list });
  } catch(e) {}
}

chrome.webNavigation.onCommitted.addListener(d => {
  if (d.url && /^https?:/.test(d.url)) addSiteIfEnabled(d.url);
});



// --- Apply geo to all existing target tabs ---
async function applyGeoToAllTabs(geo) {
  try {
    const tabs = await chrome.tabs.query({
      url: [
        "*://*.facebook.com/*", 
        "*://*.instagram.com/*", 
        "*://*.accountscenter.facebook.com/*",
        "*://*.google.com/maps/*",
        "*://maps.google.com/*"
      ]
    });
    
    for (const tab of tabs) {
      if (tab.url && (isTargetUrl(tab.url) || tab.url.includes('google.com/maps') || tab.url.includes('maps.google.com'))) {
        await attachAndSetGeo(tab.id, geo);
      }
    }
  } catch(e) {
    console.error("Failed to apply geo to existing tabs:", e);
  }
}

// --- Auto re-apply geo when tab updates ---
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    const isTarget = isTargetUrl(tab.url) || 
                     tab.url.includes('google.com/maps') || 
                     tab.url.includes('maps.google.com');
    
    if (isTarget) {
      const st = await chrome.storage.local.get([K.enabled, K.lastGeo]);
      if (st[K.enabled] && st[K.lastGeo]) {
        await attachAndSetGeo(tabId, st[K.lastGeo]);
      }
    }
  }
});



// ==== FIX AUTH FOR ALL HTTP/HTTPS CONNECT REQUESTS ====
let globalProxyAuth = null;

// always attach AUTH before ANY request goes out
chrome.webRequest.onAuthRequired.addListener(
  function(details) {
    if (!globalProxyAuth) return { cancel: false };

    return {
      authCredentials: {
        username: globalProxyAuth.username,
        password: globalProxyAuth.password
      }
    };
  },
  { urls: ["<all_urls>"] },
  ["blocking"]
);

// store auth globally when enabling proxy
async function setGlobalProxyAuth(cfg) {
  if (cfg.username && cfg.password) {
    globalProxyAuth = {
      username: cfg.username,
      password: cfg.password
    };
  } else {
    globalProxyAuth = null;
  }
}

// --- Handle messages from popup ---
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {

    if (msg.type === "enableProxy") {
      try {
        // Validate config first
        if (!msg.cfg) {
          sendResponse({ ok: false, error: "Config không hợp lệ" });
          return;
        }
        
        if (msg.cfg.mode !== "pac" && (!msg.cfg.host || !msg.cfg.port)) {
          sendResponse({ ok: false, error: "Host và Port không được để trống" });
          return;
        }
        
        await setIcon("on");
        await setGlobalProxyAuth(msg.cfg); // Set global auth
        
        // Apply proxy với error handling
        const applyResult = await applyProxy(msg.cfg);
        if (!applyResult || !applyResult.success) {
          await setIcon("off");
          await clearProxy();
          sendResponse({ ok: false, error: "Không thể áp dụng proxy settings" });
          return;
        }
        
        const geo = await geolocateByHost(msg.cfg.host || "1.1.1.1");

        await chrome.storage.local.set({
          [K.enabled]: true,
          [K.cfg]: msg.cfg,
          [K.lastGeo]: geo
        });

        // QUAN TRỌNG: Áp dụng geo override cho TẤT CẢ các tab Facebook/Instagram đã mở
        await applyGeoToAllTabs(geo);

        // Test proxy connection
        proxyWorking = await testProxyConnection(msg.cfg);
        
        if (!proxyWorking) {
          // Proxy không hoạt động - block internet
          console.warn("⚠️ Proxy không hoạt động - Blocking internet connections");
          enableBlocking();
          await chrome.storage.local.set({ [K.proxyWorking]: false });
        } else {
          // Proxy hoạt động - disable blocking
          disableBlocking();
          await chrome.storage.local.set({ [K.proxyWorking]: true });
        }

        // Test proxy connection by checking actual IP
        let actualIP = null;
        try {
          // Try to get actual IP through proxy
          const ipResponse = await fetch("https://api.ipify.org?format=json", { 
            cache: "no-store",
            signal: AbortSignal.timeout(5000) // 5 second timeout
          });
          const ipData = await ipResponse.json();
          actualIP = ipData.ip;
        } catch (e) {
          // If fetch fails, proxy might not be working
          console.warn("Could not verify proxy connection:", e);
        }

        sendResponse({ 
          ok: true, 
          geo, 
          latency: await pingTest(),
          actualIP: actualIP,
          proxyWorking: proxyWorking,
          proxyWarning: !proxyWorking ? "⚠️ Proxy không hoạt động - Internet đã bị block để tránh fallback về DIRECT" : null
        });
      } catch (error) {
        console.error("Error enabling proxy:", error);
        await setIcon("off");
        await clearProxy();
        sendResponse({ ok: false, error: error.message || "Lỗi không xác định" });
      }
    }

    else if (msg.type === "disableProxy") {
      await setIcon("off");
      globalProxyAuth = null; // Clear global auth
      await clearProxy();
      disableBlocking(); // Disable blocking when proxy is disabled
      proxyWorking = false;
      await chrome.storage.local.set({ 
        [K.enabled]: false,
        [K.proxyWorking]: false
      });

      const tabs = await chrome.tabs.query({
        url: ["*://*.facebook.com/*","*://*.instagram.com/*","*://*.accountscenter.facebook.com/*"]
      });

      for (const t of tabs)
        await clearGeoForTab(t.id);

      sendResponse({ ok: true });
    }

    else if (msg.type === "getState") {
      const st = await chrome.storage.local.get([K.enabled, K.cfg, K.lastGeo, K.sites]);
      sendResponse({ ok: true, state: st });
    }

    else if (msg.type === "ping") {
      sendResponse({ ok: true, ms: await pingTest() });
    }

    else if (msg.type === "getSites") {
      const st = await chrome.storage.local.get([K.sites]);
      sendResponse({ ok: true, sites: st[K.sites] || [] });
    }

    else if (msg.type === "syncIcon") {
      await syncIconState();
      sendResponse({ ok: true });
    }

  })();

  return true;
});



// --- Installed ---
chrome.runtime.onInstalled.addListener(async () => {
  await syncIconState(); // Sync icon với trạng thái hiện tại
});

// --- Startup ---
chrome.runtime.onStartup.addListener(async () => {
  const st = await chrome.storage.local.get([K.enabled, K.cfg, K.lastGeo, K.proxyWorking]);

  if (st[K.enabled] && st[K.cfg]) {
    await setGlobalProxyAuth(st[K.cfg]); // Restore global auth
    await applyProxy(st[K.cfg]);
    const geo = st[K.lastGeo] || await geolocateByHost(st[K.cfg].host || "1.1.1.1");
    await chrome.storage.local.set({ [K.lastGeo]: geo });
    await setIcon("on"); // Icon sẽ tự động có badge "ON"
    
    // Test proxy connection on startup
    proxyWorking = await testProxyConnection(st[K.cfg]);
    if (!proxyWorking) {
      enableBlocking();
    } else {
      disableBlocking();
    }
    await chrome.storage.local.set({ [K.proxyWorking]: proxyWorking });
    
    // Áp dụng geo override cho các tab đã mở khi khởi động lại
    if (geo) {
      await applyGeoToAllTabs(geo);
    }
  } else {
    await setIcon("off"); // Icon sẽ tự động có badge "OFF"
    disableBlocking();
    proxyWorking = false;
  }
});

// --- Sync icon khi popup mở (đảm bảo icon luôn đúng) ---
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "syncIcon") {
    syncIconState().then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }
});
