// ===== HA-StealthProxy — background.js (clean + auto auth fixed) =====

// --- Storage keys (unified) ---
const K = {
  enabled: 'proxyEnabled',
  cfg: 'proxyConfig',
  lastGeo: 'lastGeo',
  sites: 'sites',
  proxyWorking: 'proxyWorking', // Track if proxy is actually working
  autoVisitEnabled: 'autoVisitEnabled',
  autoVisitWebsites: 'autoVisitWebsites',
  autoVisitSettings: 'autoVisitSettings'
};

// --- Proxy Status Tracking ---
let proxyWorking = false;
let blockListener = null;

// --- Auto Visit Tracking ---
let autoVisitTimer = null;
let autoVisitCurrentIndex = 0;

// --- AUTH AUTO FIX — KHÔNG BAO GIỜ BỊ CHROME HỎI USER/PASS ---
let authListener = null;

async function enableAuthAuto(cfg) {
  if (!cfg.username || !cfg.password) return;

  // xóa listener cũ nếu có
  if (authListener) {
    try { chrome.webRequest.onAuthRequired.removeListener(authListener); } catch(e) {}
  }

  authListener = function(details, callback) {
    if (typeof callback === 'function') {
      callback({
        authCredentials: {
          username: cfg.username,
          password: cfg.password
        }
      });
    } else {
      // Fallback for MV3
      return {
        authCredentials: {
          username: cfg.username,
          password: cfg.password
        }
      };
    }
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
        url.includes('ip-api.com') ||
        url.includes('google.com/generate_204')) {
      return {}; // Allow
    }
    
    // Block all other requests
    console.log('[HA-StealthProxy] Blocking request:', details.url);
    return { cancel: true };
  };
  
  try {
    chrome.webRequest.onBeforeRequest.addListener(
      blockListener,
      { urls: ["<all_urls>"] },
      ["blocking"]
    );
    console.log('[HA-StealthProxy] Internet blocking enabled - Proxy không hoạt động');
  } catch (e) {
    // In Manifest V3, blocking may not work for all extensions
    // This is expected behavior - just log the warning
    console.warn('[HA-StealthProxy] Blocking listener may not work:', e.message);
    console.warn('[HA-StealthProxy] This is normal in Manifest V3 - blocking may be limited');
  }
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
  // For PAC mode, assume it works initially - actual verification will happen when checking IP
  if (cfg.mode === "pac") {
    console.log('[HA-StealthProxy] PAC mode: Assuming proxy works initially');
    // Return true to allow connection, actual verification will be done via IP check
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
      
      // Apply PAC script - Chrome will validate it automatically
      // We don't use new Function() here because it violates CSP
      // Note: PAC scripts are evaluated by Chrome's proxy system, not by our extension
      // So CSP restrictions don't apply to PAC script execution
      console.log('[HA-StealthProxy] Applying PAC script, length:', cfg.pacRules.length);
      console.log('[HA-StealthProxy] PAC script preview:', cfg.pacRules.substring(0, 200));
      
      // Debug: Check if PAC script contains proxy string
      const proxyStringPattern = /(PROXY|HTTP|HTTPS|SOCKS5)\s+[\d\.a-zA-Z]+:\d+/;
      const proxyMatch = cfg.pacRules.match(proxyStringPattern);
      if (proxyMatch) {
        console.log('[HA-StealthProxy] Found proxy string in PAC:', proxyMatch[0]);
      } else {
        console.warn('[HA-StealthProxy] ⚠️ No proxy string found in PAC script!');
      }
      
      // Debug: Check expected proxy
      if (cfg.host && cfg.port) {
        const proxyType = (cfg.type || 'http').toLowerCase();
        let pacProxyType;
        if (proxyType === 'http' || proxyType === 'https') {
          pacProxyType = 'PROXY';
        } else if (proxyType === 'socks5' || proxyType === 'socks') {
          pacProxyType = 'SOCKS5';
        } else {
          pacProxyType = 'PROXY';
        }
        const expectedProxy = `${pacProxyType} ${cfg.host}:${cfg.port}`;
        console.log('[HA-StealthProxy] Expected proxy string:', expectedProxy);
        
        // Check if PAC script contains expected proxy string (with or without quotes)
        const hasProxy = cfg.pacRules.includes(expectedProxy) || 
                        cfg.pacRules.includes(`'${expectedProxy}'`) || 
                        cfg.pacRules.includes(`"${expectedProxy}"`);
        
        if (hasProxy) {
          console.log('[HA-StealthProxy] ✅ PAC script contains expected proxy string');
        } else {
          console.warn('[HA-StealthProxy] ⚠️ PAC script does NOT contain expected proxy string!');
          console.warn('[HA-StealthProxy] This may cause Chrome to fallback to DIRECT');
        }
      }
      
      try {
        // Validate PAC script syntax before applying
        // Check if it contains FindProxyForURL function
        if (!cfg.pacRules.includes('function FindProxyForURL') && !cfg.pacRules.includes('FindProxyForURL')) {
          throw new Error('PAC script must contain FindProxyForURL function');
        }
        
        // Check if proxy string exists in PAC script
        if (!cfg.pacRules.match(proxyStringPattern)) {
          console.warn('[HA-StealthProxy] ⚠️ Warning: No valid proxy string found in PAC script');
        }
        
        // Clear existing proxy settings first to avoid caching issues
        try {
          await chrome.proxy.settings.clear({ scope: "regular" });
          await new Promise(resolve => setTimeout(resolve, 200));
        } catch (e) {
          // Ignore clear errors
        }
        
        // Clean PAC script - remove any potential issues
        let cleanPACRules = cfg.pacRules.trim();
        
        // Ensure PAC script ends properly
        if (!cleanPACRules.endsWith('}')) {
          console.warn('[HA-StealthProxy] ⚠️ PAC script may not be properly closed');
        }
        
        // Chrome requires PAC script to be ASCII only
        // Convert any non-ASCII characters to ASCII or remove them
        // Check if PAC script contains non-ASCII characters
        const hasNonASCII = /[^\x00-\x7F]/.test(cleanPACRules);
        if (hasNonASCII) {
          console.warn('[HA-StealthProxy] ⚠️ PAC script contains non-ASCII characters, converting...');
          
          // Remove or convert non-ASCII characters
          // Keep ASCII characters and common escape sequences
          cleanPACRules = cleanPACRules
            .split('')
            .map(char => {
              const code = char.charCodeAt(0);
              // Keep ASCII characters (0-127)
              if (code <= 127) {
                return char;
              }
              // Convert non-ASCII to empty string or ASCII equivalent
              // For domain names, we should convert to Punycode, but that's complex
              // For now, just remove non-ASCII characters
              return '';
            })
            .join('');
          
          console.warn('[HA-StealthProxy] ⚠️ Non-ASCII characters removed from PAC script');
        }
        
        // Final validation: ensure PAC script is ASCII only
        const isASCII = /^[\x00-\x7F]*$/.test(cleanPACRules);
        if (!isASCII) {
          throw new Error('PAC script must contain only ASCII characters');
        }
        
        // Apply PAC script
        await chrome.proxy.settings.set({
          value: { 
            mode: "pac_script", 
            pacScript: { data: cleanPACRules }
          },
          scope: "regular"
        });
        
        // Wait longer for Chrome to process the PAC script
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Verify PAC script was applied
        const currentSettings = await chrome.proxy.settings.get({});
        console.log('[HA-StealthProxy] PAC script applied. Current proxy settings:', currentSettings);
        
        if (currentSettings.value && currentSettings.value.mode === "pac_script") {
          console.log('[HA-StealthProxy] ✅ PAC script successfully applied');
          
          // Debug: Log actual PAC script data if available
          if (currentSettings.value.pacScript && currentSettings.value.pacScript.data) {
            const actualPAC = currentSettings.value.pacScript.data;
            const actualProxyMatch = actualPAC.match(proxyStringPattern);
            if (actualProxyMatch) {
              console.log('[HA-StealthProxy] Actual proxy string in applied PAC:', actualProxyMatch[0]);
              
              // Count occurrences of proxy string
              const escapedProxy = actualProxyMatch[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const proxyCount = (actualPAC.match(new RegExp(escapedProxy, 'g')) || []).length;
              console.log('[HA-StealthProxy] Proxy string occurrences in PAC:', proxyCount);
              
              // Verify all return statements use the proxy
              const returnStatements = actualPAC.match(/return\s+['"](PROXY|HTTP|HTTPS|SOCKS5|DIRECT)[^'"]*['"]/g);
              if (returnStatements) {
                console.log('[HA-StealthProxy] Return statements in PAC:', returnStatements.length);
                const proxyReturns = returnStatements.filter(r => r.includes(actualProxyMatch[0]));
                console.log('[HA-StealthProxy] Return statements using proxy:', proxyReturns.length);
              }
            } else {
              console.warn('[HA-StealthProxy] ⚠️ No proxy string found in applied PAC script!');
              console.warn('[HA-StealthProxy] PAC script preview:', actualPAC.substring(0, 500));
            }
          }
        } else {
          console.warn('[HA-StealthProxy] ⚠️ PAC script may not have been applied correctly');
        }
      } catch (e) {
        console.error('[HA-StealthProxy] Failed to apply PAC script:', e);
        throw e;
      }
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

// User-Agent rotation helper function (duplicated from module for background.js use)
// Note: In background.js we can't import modules, so we keep a copy here
// The module version in user-agent-rotation.js is the source of truth
function getUserAgentForLocation(countryCode, language) {
  // Diverse User-Agents by region with different Chrome versions and platforms
  // Each country/region has unique User-Agent to match real-world distribution
  // This should match modules/user-agent-rotation.js
  const userAgents = {
    // North America - Windows 10/11, various Chrome versions
    'US': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'CA': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'MX': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    
    // Europe - Mix of Windows versions and Chrome versions
    'GB': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'DE': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'FR': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'IT': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'ES': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'NL': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'PL': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'RU': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    
    // Asia Pacific - Different versions and some MacOS
    'TH': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'VN': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'JP': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'KR': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'CN': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    'TW': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'HK': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'SG': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'MY': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'ID': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'PH': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'IN': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'AU': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'NZ': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    
    // Middle East & Africa
    'AE': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'SA': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'TR': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'IL': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'ZA': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    
    // South America
    'BR': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'AR': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'CL': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  };
  
  // Return User-Agent for country, or default to US
  return userAgents[countryCode] || userAgents['US'];
}

async function attachAndSetGeo(tabId, { lat, lon, accuracy, timezone, countryCode, language }) {
  let wasAttached = false;
  
  try {
    // Attach debugger (ignore error if already attached)
    await chrome.debugger.attach({ tabId }, "1.3");
    wasAttached = true;
  } catch(e) {
    // Tab might already be attached, try to set geo anyway
    if (e.message && !e.message.includes("Another debugger") && !e.message.includes("Invalid path")) {
      console.log(`Debugger attach warning for tab ${tabId}:`, e.message);
    }
    // Ignore "Invalid path" errors - they're harmless
    if (e.message && e.message.includes("Invalid path")) {
      return; // Skip if invalid path
    }
  }
  
  try {
    // Set geolocation
    await chrome.debugger.sendCommand(
      { tabId }, "Emulation.setGeolocationOverride",
      { latitude: lat, longitude: lon, accuracy: accuracy ?? 100 }
    );
    console.log(`Geo override applied to tab ${tabId}: ${lat}, ${lon}`);
    
    // Set timezone if available
    if (timezone) {
      // Ensure timezone is a string
      const timezoneStr = typeof timezone === 'string' ? timezone : String(timezone || '');
      if (!timezoneStr) {
        console.warn(`[HA-StealthProxy] Invalid timezone format for tab ${tabId}:`, timezone);
        return;
      }
      
      // Convert GMT+X format to IANA timezone if needed
      let timezoneId = timezoneStr;
      
      // If timezone is in GMT format, try to convert to IANA
      if (typeof timezoneStr === 'string' && timezoneStr.startsWith('GMT')) {
        timezoneId = convertGMTToIANA(timezoneStr, lat, lon);
      }
      
      try {
        await chrome.debugger.sendCommand(
          { tabId }, "Emulation.setTimezoneOverride",
          { timezoneId: timezoneId }
        );
        console.log(`Timezone override applied to tab ${tabId}: ${timezoneId}`);
      } catch(e) {
        console.warn(`Failed to set timezone override for tab ${tabId}:`, e.message);
        // Continue even if timezone fails
      }
    }
    
    // Set User-Agent based on location
    if (countryCode) {
      try {
        const userAgent = getUserAgentForLocation(countryCode, language);
        await chrome.debugger.sendCommand(
          { tabId }, "Network.setUserAgentOverride",
          { userAgent: userAgent }
        );
        console.log(`User-Agent override applied to tab ${tabId}: ${countryCode}`);
      } catch(e) {
        console.warn(`Failed to set User-Agent override for tab ${tabId}:`, e.message);
      }
    }
  } catch(e) {
    // Ignore "Invalid path" errors
    if (e.message && !e.message.includes("Invalid path")) {
      console.error(`Failed to set geo override for tab ${tabId}:`, e.message);
    }
  }
  
  // Detach immediately after setting geo to minimize warning visibility
  // Geo override should persist even after detach
  if (wasAttached) {
    try {
      // Small delay to ensure geo is set before detaching
      await new Promise(resolve => setTimeout(resolve, 100));
      await chrome.debugger.detach({ tabId });
    } catch(e) {
      // Ignore detach errors, especially "Invalid path"
      if (e.message && !e.message.includes("Invalid path")) {
        console.warn(`Failed to detach debugger for tab ${tabId}:`, e.message);
      }
    }
  }
}

// Convert GMT+X format to IANA timezone
function convertGMTToIANA(gmtString, lat, lon) {
  // Try to match GMT offset
  const match = gmtString.match(/GMT([+-])(\d+)/);
  if (!match) return 'UTC';
  
  const sign = match[1] === '+' ? 1 : -1;
  const hours = parseInt(match[2], 10);
  const offsetMinutes = sign * hours * 60;
  
  // Common timezone mappings based on offset
  const offsetToTimezone = {
    '-480': 'America/Los_Angeles', // GMT-8
    '-420': 'America/Los_Angeles', // GMT-7 (PDT)
    '-360': 'America/Denver', // GMT-6
    '-300': 'America/Chicago', // GMT-5
    '-240': 'America/New_York', // GMT-4 (EDT)
    '-180': 'America/New_York', // GMT-3
    '0': 'Europe/London', // GMT+0
    '60': 'Europe/Paris', // GMT+1
    '120': 'Europe/Berlin', // GMT+2
    '180': 'Europe/Moscow', // GMT+3
    '240': 'Asia/Dubai', // GMT+4
    '300': 'Asia/Karachi', // GMT+5
    '360': 'Asia/Dhaka', // GMT+6
    '420': 'Asia/Bangkok', // GMT+7
    '480': 'Asia/Shanghai', // GMT+8
    '540': 'Asia/Tokyo', // GMT+9
    '600': 'Australia/Sydney', // GMT+10
  };
  
  const key = offsetMinutes.toString();
  if (offsetToTimezone[key]) {
    return offsetToTimezone[key];
  }
  
  // Fallback: Use lat/lon to estimate timezone
  // For Asia region (common proxy locations)
  if (lat >= 0 && lon >= 100 && lon <= 120) {
    return 'Asia/Bangkok'; // GMT+7
  } else if (lat >= 0 && lon >= 120 && lon <= 140) {
    return 'Asia/Shanghai'; // GMT+8
  } else if (lat >= 0 && lon >= 140) {
    return 'Asia/Tokyo'; // GMT+9
  } else if (lat >= 0 && lon >= 0 && lon <= 30) {
    return 'Europe/London'; // GMT+0
  } else if (lat >= 0 && lon >= 30 && lon <= 60) {
    return 'Europe/Paris'; // GMT+1
  }
  
  // Default fallback
  return 'UTC';
}

async function clearGeoForTab(tabId) {
  try {
    // Attach if needed to clear geo override
    await chrome.debugger.attach({ tabId }, "1.3");
    await chrome.debugger.sendCommand({ tabId }, "Emulation.clearGeolocationOverride");
    try {
      await chrome.debugger.sendCommand({ tabId }, "Emulation.clearTimezoneOverride");
    } catch(e) {
      // Ignore if timezone override doesn't exist
    }
    await chrome.debugger.detach({ tabId });
  } catch(e) {
    // Ignore errors (tab might not be attached or already cleared)
  }
}



// --- Action icon ---
async function setIcon(state) {
  let badgeText = "";
  let badgeColor = "";
  
  // Icon đã được set trong manifest.json, không cần set lại
  // Chỉ cần set badge để hiển thị trạng thái
  
  if (state === "on") {
    badgeText = "ON";
    badgeColor = "#31a24c"; // Green
  } else if (state === "off") {
    badgeText = "OFF";
    badgeColor = "#e02c4f"; // Red
  } else {
    badgeText = "";
  }
  
  // Set badge để hiển thị trạng thái rõ ràng hơn
  try {
    if (badgeText) {
      await chrome.action.setBadgeText({ text: badgeText });
      await chrome.action.setBadgeBackgroundColor({ color: badgeColor });
    } else {
      await chrome.action.setBadgeText({ text: "" });
    }
    // Check for errors
    if (chrome.runtime.lastError) {
      console.warn("Badge set error:", chrome.runtime.lastError.message);
    }
  } catch (e) {
    console.error("Failed to set badge:", e);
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

      // Map country code to language (expanded list)
      const countryToLang = {
        'US': 'en-US', 'GB': 'en-GB', 'CA': 'en-CA', 'AU': 'en-AU', 'NZ': 'en-NZ',
        'VN': 'vi-VN', 'TH': 'th-TH', 'ID': 'id-ID', 'MY': 'ms-MY',
        'SG': 'en-SG', 'PH': 'en-PH', 'JP': 'ja-JP', 'KR': 'ko-KR',
        'CN': 'zh-CN', 'TW': 'zh-TW', 'HK': 'zh-HK', 'MO': 'zh-MO',
        'DE': 'de-DE', 'AT': 'de-AT', 'CH': 'de-CH',
        'FR': 'fr-FR', 'BE': 'fr-BE', 'CH': 'fr-CH', 'LU': 'fr-LU',
        'ES': 'es-ES', 'MX': 'es-MX', 'AR': 'es-AR', 'CO': 'es-CO', 'CL': 'es-CL', 'PE': 'es-PE',
        'IT': 'it-IT', 'PT': 'pt-PT', 'BR': 'pt-BR',
        'RU': 'ru-RU', 'UA': 'uk-UA', 'BY': 'be-BY', 'KZ': 'kk-KZ',
        'IN': 'en-IN', 'PK': 'ur-PK', 'BD': 'bn-BD',
        'NL': 'nl-NL', 'BE': 'nl-BE',
        'PL': 'pl-PL', 'CZ': 'cs-CZ', 'SK': 'sk-SK', 'HU': 'hu-HU', 'RO': 'ro-RO',
        'SE': 'sv-SE', 'NO': 'nb-NO', 'DK': 'da-DK', 'FI': 'fi-FI',
        'TR': 'tr-TR', 'SA': 'ar-SA', 'AE': 'ar-AE', 'EG': 'ar-EG',
        'IL': 'he-IL', 'GR': 'el-GR', 'ZA': 'en-ZA', 'NG': 'en-NG'
      };
      const language = countryToLang[data.country_code] || 'en-US';
      
      // Get User-Agent for this location
      const userAgent = getUserAgentForLocation(data.country_code, language);

      return {
        lat: data.latitude,
        lon: data.longitude,
        accuracy: 100,
        countryCode: data.country_code || null,
        timezone: timezone,
        language: language,
        userAgent: userAgent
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
    language: "th-TH",
    userAgent: getUserAgentForLocation("TH", "th-TH")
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
    // Apply to all tabs, not just specific URLs
    // This ensures User-Agent and geo are set for all websites
    const tabs = await chrome.tabs.query({});
    
    for (const tab of tabs) {
      if (tab.id && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('chrome-extension://')) {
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
    const st = await chrome.storage.local.get([K.enabled, K.lastGeo]);
    if (st[K.enabled] && st[K.lastGeo]) {
      // Apply to all tabs except chrome:// and chrome-extension://
      const isTargetUrl = !tab.url.startsWith('chrome://') && 
                         !tab.url.startsWith('chrome-extension://');
      if (isTargetUrl) {
        await attachAndSetGeo(tabId, st[K.lastGeo]);
      }
    }
  }
});



// ==== FIX AUTH FOR ALL HTTP/HTTPS CONNECT REQUESTS ====
let globalProxyAuth = null;
let globalAuthListener = null;

// always attach AUTH before ANY request goes out
function setupGlobalAuthListener() {
  if (globalAuthListener) {
    try {
      chrome.webRequest.onAuthRequired.removeListener(globalAuthListener);
    } catch(e) {}
  }
  
  globalAuthListener = function(details, callback) {
    if (!globalProxyAuth) {
      if (typeof callback === 'function') {
        callback({});
      }
      return;
    }
    
    if (typeof callback === 'function') {
      callback({
        authCredentials: {
          username: globalProxyAuth.username,
          password: globalProxyAuth.password
        }
      });
    }
  };
  
  chrome.webRequest.onAuthRequired.addListener(
    globalAuthListener,
    { urls: ["<all_urls>"] },
    ["blocking"]
  );
}

// Setup global auth listener on startup
setupGlobalAuthListener();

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

        // For PAC mode, don't test connection immediately (it may timeout)
        // Instead, verify proxy by checking actual IP (but don't block on timeout)
        let actualIP = null;
        let proxyWorkingFromIP = true; // Assume working initially for PAC mode
        
        if (msg.cfg.mode === "pac") {
          // For PAC mode, verify proxy is actually working by checking IP
          disableBlocking(); // Disable blocking initially
          await chrome.storage.local.set({ [K.proxyWorking]: true }); // Assume working initially
          
          // Try to get IP to verify proxy is working
          try {
            const ipResponse = await fetch("http://ip-api.com/json", { 
              cache: "no-store",
              signal: AbortSignal.timeout(10000) // 10 second timeout
            });
            const ipData = await ipResponse.json();
            actualIP = ipData.query; // IP is in 'query' field
            
            // Check if IP matches proxy host
            if (actualIP && msg.cfg.host && actualIP !== msg.cfg.host) {
              // IP doesn't match proxy host - Chrome is likely falling back to DIRECT
              console.warn('[HA-StealthProxy] ⚠️ PAC mode: IP does not match proxy host');
              console.warn('[HA-StealthProxy] Expected IP:', msg.cfg.host, 'Actual IP:', actualIP);
              console.warn('[HA-StealthProxy] Chrome may be falling back to DIRECT - blocking internet');
              
              // Block internet to prevent DIRECT fallback
              proxyWorking = false;
              enableBlocking();
              await chrome.storage.local.set({ [K.proxyWorking]: false });
            } else if (actualIP && msg.cfg.host && actualIP === msg.cfg.host) {
              // IP matches proxy host - proxy is working
              console.log('[HA-StealthProxy] ✅ PAC mode: IP matches proxy host - proxy is working');
              proxyWorking = true;
              disableBlocking();
              await chrome.storage.local.set({ [K.proxyWorking]: true });
            }
          } catch (e) {
            // Timeout or error - assume proxy might not be working
            console.warn('[HA-StealthProxy] Could not verify PAC proxy connection:', e.message);
            // Don't block immediately - might be network issue
            proxyWorking = true; // Assume working to avoid blocking
          }
        } else {
          // For fixed server mode, test connection first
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
          
          // Then check actual IP
          try {
            const ipResponse = await fetch("https://api.ipify.org?format=json", { 
              cache: "no-store",
              signal: AbortSignal.timeout(5000) // 5 second timeout
            });
            const ipData = await ipResponse.json();
            actualIP = ipData.ip;
          } catch (e) {
            console.warn("Could not verify proxy connection:", e);
          }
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
        [K.proxyWorking]: false,
        [K.lastGeo]: null // Clear lastGeo when proxy is disabled
      });

      // Clear geo override for ALL tabs (not just Facebook/Instagram)
      const allTabs = await chrome.tabs.query({});
      for (const t of allTabs) {
        try {
          await clearGeoForTab(t.id);
        } catch(e) {
          // Ignore errors for tabs that can't be accessed
        }
      }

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

    else if (msg.type === "enableAutoVisit") {
      await chrome.storage.local.set({
        [K.autoVisitEnabled]: true,
        [K.autoVisitWebsites]: msg.websites || [],
        [K.autoVisitSettings]: msg.settings || {}
      });
      await startAutoVisit(msg.websites || [], msg.settings || {});
      sendResponse({ ok: true });
    }

    else if (msg.type === "disableAutoVisit") {
      await chrome.storage.local.set({ [K.autoVisitEnabled]: false });
      stopAutoVisit();
      sendResponse({ ok: true });
    }

    else if (msg.type === "getAutoVisitInfo") {
      const st = await chrome.storage.local.get([K.autoVisitEnabled, K.autoVisitWebsites]);
      const websites = st[K.autoVisitWebsites] || [];
      const isEnabled = st[K.autoVisitEnabled];
      
      if (!isEnabled || websites.length === 0) {
        sendResponse({ ok: true, currentIndex: -1, nextIndex: -1, timeUntilNext: 0 });
        return;
      }
      
      const currentIndex = autoVisitCurrentIndex;
      const nextIndex = (currentIndex + 1) % websites.length;
      
      // Calculate time until next visit
      let timeUntilNext = 0;
      if (autoVisitStartTime && autoVisitNextDelay > 0) {
        const elapsed = Date.now() - autoVisitStartTime;
        const remaining = Math.max(0, Math.floor((autoVisitNextDelay - elapsed) / 1000));
        timeUntilNext = remaining;
      }
      
      sendResponse({ 
        ok: true, 
        currentIndex: currentIndex,
        nextIndex: nextIndex,
        timeUntilNext: timeUntilNext
      });
    }

    else if (msg.type === "updatePrivacySettings") {
      // Save privacy settings
      await chrome.storage.local.set({ privacySettings: msg.settings });
      console.log('[HA-StealthProxy] Privacy settings updated');
      sendResponse({ ok: true });
    }

  })();

  return true;
});



// --- Installed ---
chrome.runtime.onInstalled.addListener(async () => {
  await syncIconState(); // Sync icon với trạng thái hiện tại
  
  // Restore auto visit if enabled
  try {
    const st = await chrome.storage.local.get([K.autoVisitEnabled, K.autoVisitWebsites, K.autoVisitSettings]);
    if (st[K.autoVisitEnabled] && st[K.autoVisitWebsites] && st[K.autoVisitWebsites].length > 0) {
      await startAutoVisit(st[K.autoVisitWebsites], st[K.autoVisitSettings] || {});
    }
  } catch (e) {
    console.error("[HA-StealthProxy] Error restoring auto visit:", e);
  }
});

// --- Startup ---
chrome.runtime.onStartup.addListener(async () => {
  try {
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
  } catch (e) {
    console.error("Error in startup handler:", e);
    await setIcon("off");
    disableBlocking();
  }
});

// --- Auto Visit Functions ---
let autoVisitStartTime = null;
let autoVisitNextDelay = 0;

async function startAutoVisit(websites, settings) {
  if (!websites || websites.length === 0) {
    console.warn('[HA-StealthProxy] No websites to visit');
    return;
  }
  
  // Stop existing timer if any
  stopAutoVisit();
  
  console.log('[HA-StealthProxy] Starting Auto Visit with', websites.length, 'websites');
  
  // Visit first website immediately
  await visitWebsiteInTab1(websites[0]);
  autoVisitCurrentIndex = 0; // Current website index (just visited)
  autoVisitStartTime = Date.now();
  
  // Calculate next delay
  if (settings.timeMode === 'fixed') {
    autoVisitNextDelay = (settings.fixedInterval || 30) * 1000;
  } else {
    const min = settings.randomMin || 10;
    const max = settings.randomMax || 60;
    autoVisitNextDelay = (Math.floor(Math.random() * (max - min + 1)) + min) * 1000;
  }
  
  // Schedule next visits
  scheduleNextVisit(websites, settings);
}

function scheduleNextVisit(websites, settings) {
  if (autoVisitTimer) {
    clearTimeout(autoVisitTimer);
  }
  
  // Calculate delay based on time mode
  let delayMs;
  if (settings.timeMode === 'fixed') {
    delayMs = (settings.fixedInterval || 30) * 1000;
  } else {
    // Random mode
    const min = settings.randomMin || 10;
    const max = settings.randomMax || 60;
    const randomDelay = Math.floor(Math.random() * (max - min + 1)) + min;
    delayMs = randomDelay * 1000;
  }
  
  autoVisitNextDelay = delayMs;
  autoVisitStartTime = Date.now();
  
  console.log('[HA-StealthProxy] Next visit scheduled in', delayMs / 1000, 'seconds');
  
  autoVisitTimer = setTimeout(async () => {
    // Get current websites and settings (in case they changed)
    const currentData = await chrome.storage.local.get([K.autoVisitWebsites, K.autoVisitSettings, K.autoVisitEnabled]);
    const currentWebsites = currentData[K.autoVisitWebsites] || websites;
    const currentSettings = currentData[K.autoVisitSettings] || settings;
    const isEnabled = currentData[K.autoVisitEnabled];
    
    if (!isEnabled || !currentWebsites || currentWebsites.length === 0) {
      console.log('[HA-StealthProxy] Auto Visit disabled or no websites');
      stopAutoVisit();
      return;
    }
    
    // Move to next website (cycle through list)
    autoVisitCurrentIndex = (autoVisitCurrentIndex + 1) % currentWebsites.length;
    
    await visitWebsiteInTab1(currentWebsites[autoVisitCurrentIndex]);
    
    // Schedule next visit
    scheduleNextVisit(currentWebsites, currentSettings);
  }, delayMs);
}

function stopAutoVisit() {
  if (autoVisitTimer) {
    clearTimeout(autoVisitTimer);
    autoVisitTimer = null;
  }
  autoVisitCurrentIndex = 0;
  autoVisitStartTime = null;
  autoVisitNextDelay = 0;
  console.log('[HA-StealthProxy] Auto Visit stopped');
}

async function visitWebsiteInTab1(website) {
  try {
    if (!website || !website.url) {
      console.warn('[HA-StealthProxy] Invalid website:', website);
      return;
    }
    
    // Get all tabs
    const tabs = await chrome.tabs.query({});
    
    // Find Tab 1 (first tab, usually index 0)
    // Sort tabs by index to ensure we get the first one
    tabs.sort((a, b) => (a.index || 0) - (b.index || 0));
    const tab1 = tabs[0];
    
    if (!tab1) {
      console.warn('[HA-StealthProxy] No tabs found');
      return;
    }
    
    // Update Tab 1 with the website URL
    await chrome.tabs.update(tab1.id, { url: website.url });
    console.log('[HA-StealthProxy] Visiting website in Tab 1:', website.url, website.name || '');
  } catch (error) {
    console.error('[HA-StealthProxy] Error visiting website:', error);
  }
}

