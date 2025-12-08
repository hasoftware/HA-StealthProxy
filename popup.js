// ===== KHỐI MÃ NGUỒN DUY NHẤT ĐỂ ĐIỀU KHIỂN GIAO DIỆN SÁNG/TỐI =====
(function initTheme() {
  const themeBtn = document.getElementById("themeBtn");
  const themeIcon = document.getElementById("themeIcon");
  function applyTheme(theme) {
    if (!themeIcon) return;
    document.documentElement.setAttribute("data-theme", theme);
    themeIcon.src = theme === "dark" ? "icons/sun.png" : "icons/moon.png";
    try {
      localStorage.setItem("ha-stealth-proxy-theme", theme);
    } catch (e) {
      console.error("Failed to save theme:", e);
    }
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const currentTheme = document.documentElement.getAttribute("data-theme");
      applyTheme(currentTheme === "light" ? "dark" : "light");
    });
  }
  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem("ha-stealth-proxy-theme") || "light";
  } catch (e) {
    console.error("Failed to read saved theme:", e);
  }
  applyTheme(savedTheme);
})();

// ===== TAB SYSTEM =====
function initTabs() {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  function switchTab(tabName) {
    // Remove active class from all buttons and contents
    tabButtons.forEach(btn => btn.classList.remove("active"));
    tabContents.forEach(content => content.classList.remove("active"));

    // Add active class to selected button and content
    const selectedBtn = document.querySelector(`[data-tab="${tabName}"]`);
    // Handle tab name conversion: autovisit -> Autovisit, privacy -> Privacy
    let tabContentId;
    if (tabName === 'autovisit') {
      tabContentId = 'tabAutovisit';
    } else if (tabName === 'privacy') {
      tabContentId = 'tabPrivacy';
    } else {
      tabContentId = `tab${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`;
    }
    const selectedContent = document.getElementById(tabContentId);
    
    if (selectedBtn && selectedContent) {
      selectedBtn.classList.add("active");
      selectedContent.classList.add("active");
      
      // Initialize privacy dashboard when switching to privacy tab
      if (tabName === 'privacy') {
        setTimeout(() => initPrivacyDashboard(), 100); // Small delay to ensure DOM is ready
      }
      
      // Save active tab to localStorage
      try {
        localStorage.setItem("ha-stealth-proxy-active-tab", tabName);
      } catch (e) {
        console.error("Failed to save active tab:", e);
      }
    }
  }

  // Add click listeners to tab buttons
  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const tabName = btn.getAttribute("data-tab");
      switchTab(tabName);
    });
  });

  // Restore last active tab
  try {
    const savedTab = localStorage.getItem("ha-stealth-proxy-active-tab") || "usage";
    switchTab(savedTab);
  } catch (e) {
    console.error("Failed to restore active tab:", e);
    switchTab("usage");
  }
}

// Initialize tabs when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initTabs);
} else {
  initTabs();
}

// ===== HÀM HIỂN THỊ THÔNG BÁO =====
let notificationTimeout;
function showNotification(type, message) {
  const notification = document.getElementById("notification");
  const iconEl = document.getElementById("notificationIcon");
  const messageEl = document.getElementById("notificationMessage");
  const closeBtn = document.getElementById("notificationClose");
  if (!notification || !iconEl || !messageEl || !closeBtn) return;
  clearTimeout(notificationTimeout);
  messageEl.textContent = message;
  notification.className = "notification";
  notification.classList.add(type);
  iconEl.textContent = type === "success" ? "✓" : "✕";
  notification.classList.add("show");
  notificationTimeout = setTimeout(() => {
    notification.classList.remove("show");
  }, 4000);
  closeBtn.onclick = () => {
    clearTimeout(notificationTimeout);
    notification.classList.remove("show");
  };
}

// ===== CÁC CHỨC NĂNG CỐT LÕI CỦA HA-StealthProxy =====
// ===== HIỆU ỨNG PING MỚI (v1.1) =====
function setPing(ms) {
  const pingDot = document.getElementById("pingDot");
  const pingDotConnected = document.getElementById("pingDotConnected");
  const pingText = document.getElementById("pingText");
  const pingTextConnected = document.getElementById("pingTextConnected");
  
  const pingDots = [pingDot, pingDotConnected].filter(Boolean);
  const pingTexts = [pingText, pingTextConnected].filter(Boolean);
  
  if (pingDots.length === 0 || pingTexts.length === 0) return;

  // Reset class về mặc định
  pingDots.forEach(dot => {
    dot.className = "";
    dot.classList.add("ping-dot");
  });

  // Trường hợp lỗi hoặc không có ping
  if (ms < 0) {
    pingDots.forEach(dot => dot.classList.add("offline"));
    pingTexts.forEach(text => text.textContent = "Ping: Lỗi");
    return;
  }

  // Gán màu & hiệu ứng tương ứng
  const pingClass = ms < 200 ? "green" : (ms < 600 ? "yellow" : "red");
  pingDots.forEach(dot => dot.classList.add(pingClass));
  pingTexts.forEach(text => text.textContent = `Ping: ${ms} ms`);
}

function flagEmoji(countryCode) {
  if (!countryCode || countryCode.length !== 2) return "🏳️";
  return String.fromCodePoint(
    ...[...countryCode.toUpperCase()].map(
      (char) => 0x1f1e6 + char.charCodeAt(0) - 65
    )
  );
}

function updateGeoUI(geo) {
  if (!geo) return;
  const lat = geo.lat || 0,
    lon = geo.lon || 0,
    country = geo.countryCode || null;
  const geoText = document.getElementById("geoTextMain");
  const geoTextConnected = document.getElementById("geoTextConnected");
  const flag = document.getElementById("flagMain");
  const flagConnected = document.getElementById("flagConnected");
  const geoValue = isNaN(lat) || isNaN(lon) ? "–" : `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  const flagValue = flagEmoji(country);
  
  if (geoText) geoText.textContent = geoValue;
  if (geoTextConnected) geoTextConnected.textContent = geoValue;
  if (flag) flag.textContent = flagValue;
  if (flagConnected) flagConnected.textContent = flagValue;
}

async function updatePing() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "ping" });
    if (response?.ok) setPing(response.ms);
  } catch (e) {
    setPing(-1);
  }
}

async function refreshSites() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "getSites" });
    if (response?.ok) {
      const sites = response.sites || [];
      const listElement = document.getElementById("sitesList");
      listElement.innerHTML = "";
      if (sites.length === 0) {
        listElement.innerHTML =
          '<li class="site-item muted">(Chưa có trang nào)</li>';
      } else {
        sites.forEach((hostname) => {
          const li = document.createElement("li");
          li.className = "site-item";
          li.textContent = hostname;
          listElement.appendChild(li);
        });
      }
    }
  } catch (e) {
    console.error("Failed to refresh sites:", e);
  }
}

function readConfigFromUI() {
  return {
    type: document.getElementById("proxyType").value,
    host: (document.getElementById("proxyHost").value || "").trim(),
    port: parseInt(document.getElementById("proxyPort").value, 10),
    username: (document.getElementById("proxyUser").value || "").trim(),
    password: (document.getElementById("proxyPass").value || "").trim(),
    mode: document.getElementById("proxyMode").value,
    pacRules: document.getElementById("pacRules").value,
    nickname: (document.getElementById("proxyNickname").value || "").trim(),
    expiry: (document.getElementById("proxyExpiry").value || "").trim(),
  };
}

function validateConfig(config) {
  // Validate PAC mode
  if (config.mode === "pac") {
    if (!config.pacRules || config.pacRules.trim() === "") {
      showNotification("error", "Vui lòng nhập PAC Rules hoặc chuyển sang Fixed Server mode.");
    return false;
  }
    // PAC mode doesn't require host/port
  return true;
}

  // Validate Fixed Server mode
  if (!config.host || !config.port) {
    showNotification("error", "Vui lòng điền đầy đủ Host và Port.");
    return false;
  }
  
  if (config.host.trim() === "") {
    showNotification("error", "Host không được để trống.");
    return false;
  }
  
  const port = parseInt(config.port);
  if (isNaN(port) || port < 1 || port > 65535) {
    showNotification("error", "Port phải là số từ 1 đến 65535.");
    return false;
  }
  
  // Basic host validation (IP or domain)
  const hostPattern = /^([a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$|^(\d{1,3}\.){3}\d{1,3}$|^localhost$|^[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?$/;
  if (!hostPattern.test(config.host.trim())) {
    showNotification("error", "Host không hợp lệ. Vui lòng nhập địa chỉ IP hoặc domain hợp lệ.");
    return false;
  }

  return true;
}

// ===== CHỨC NĂNG QUẢN LÝ PROXY MỚI =====
async function getSavedProxies() {
  const data = await chrome.storage.local.get("savedProxies");
  return data.savedProxies || [];
}

// ===== CHỨC NĂNG QUẢN LÝ RULE CONFIG =====
async function getSavedRuleConfigs() {
  const data = await chrome.storage.local.get("savedRuleConfigs");
  return data.savedRuleConfigs || [];
}

// Populate proxy dropdown for usage tab
async function populateProxyDropdown() {
  const proxies = await getSavedProxies();
  const dropdown = document.getElementById("selectedProxyUsage");
  
  if (!dropdown) return;
  
  dropdown.innerHTML = '<option value="">-- Chọn proxy để sử dụng --</option>';
  
  proxies.forEach((proxy, index) => {
    const displayName = proxy.username
      ? `${proxy.username}@${proxy.host}:${proxy.port}`
      : `${proxy.host}:${proxy.port}`;
    const option = new Option(displayName, index);
    dropdown.add(option);
  });
}

// Show selected proxy info
function showSelectedProxyInfo(proxy) {
  const infoSection = document.getElementById("selectedProxyInfo");
  const typeEl = document.getElementById("selectedProxyType");
  const nameEl = document.getElementById("selectedProxyName");
  const detailsEl = document.getElementById("selectedProxyDetails");
  
  if (!infoSection || !proxy) return;
  
  const displayName = proxy.username
    ? `${proxy.username}@${proxy.host}:${proxy.port}`
    : `${proxy.host}:${proxy.port}`;
  const typeLabel = (proxy.type || "http").toUpperCase();
  
  // Format expiry date if exists
  let expiryHtml = "";
  if (proxy.expiry) {
    try {
      const expiryDate = new Date(proxy.expiry);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      expiryDate.setHours(0, 0, 0, 0);
      const daysLeft = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
      let expiryText = "";
      let expiryColor = "";
      
      if (daysLeft < 0) {
        expiryText = `HSD: Đã hết hạn (${expiryDate.toLocaleDateString('vi-VN')})`;
        expiryBgColor = "var(--accent-danger)"; // Red background for expired
      } else if (daysLeft === 0) {
        expiryText = `HSD: Hết hạn hôm nay`;
        expiryBgColor = "var(--accent-danger)"; // Red background for expiring today
      } else if (daysLeft <= 7) {
        expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
        expiryBgColor = "var(--accent-danger)"; // Red background for <= 7 days
      } else {
        expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
        expiryBgColor = "var(--accent-success)"; // Green background for > 7 days
      }
      
      expiryHtml = `<div class="proxy-item-expiry" style="background-color: ${expiryBgColor}; color: #ffffff !important;">${expiryText}</div>`;
    } catch (e) {
      expiryHtml = `<div class="proxy-item-expiry" style="background-color: var(--accent-danger); color: #ffffff !important;">HSD: ${proxy.expiry}</div>`;
    }
  }
  
  const details = [
    proxy.mode === "pac" ? "PAC Mode" : "Fixed Server",
    proxy.username ? "Có xác thực" : "Không xác thực"
  ].join(" • ");
  
  typeEl.textContent = typeLabel;
  nameEl.textContent = proxy.nickname || displayName;
  if (detailsEl) {
    detailsEl.innerHTML = `
      ${proxy.nickname ? `<div>${displayName}</div>` : ""}
      <div>${details}</div>
      ${expiryHtml}
    `;
  }
  infoSection.style.display = "block";
}

// Hide selected proxy info
function hideSelectedProxyInfo() {
  const infoSection = document.getElementById("selectedProxyInfo");
  if (infoSection) {
    infoSection.style.display = "none";
  }
}

// Get selected proxy config for usage
let selectedProxyForUsage = null;
let selectedRuleConfigForUsage = null;

// Render proxy list
async function renderProxyList() {
  const proxies = await getSavedProxies();
  const proxyListEl = document.getElementById("proxyList");
  
  if (!proxyListEl) return;
  
  if (proxies.length === 0) {
    proxyListEl.innerHTML = `
      <div class="proxy-list-empty">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="currentColor" viewBox="0 0 16 16" class="empty-icon">
          <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16"/>
          <path d="M7.002 11a1 1 0 1 1 2 0 1 1 0 0 1-2 0M7.1 4.995a.905.905 0 1 1 1.8 0l-.35 3.507a.552.552 0 0 1-1.1 0z"/>
        </svg>
        <p class="empty-text">Chưa có proxy nào được lưu</p>
      </div>
    `;
    return;
  }
  
  proxyListEl.innerHTML = proxies.map((proxy, index) => {
    const displayName = proxy.username
      ? `${proxy.username}@${proxy.host}:${proxy.port}`
      : `${proxy.host}:${proxy.port}`;
    const typeLabel = (proxy.type || "http").toUpperCase();
    
    // Format expiry date if exists
    let expiryHtml = "";
    if (proxy.expiry) {
      try {
        const expiryDate = new Date(proxy.expiry);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        expiryDate.setHours(0, 0, 0, 0);
        const daysLeft = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
        let expiryText = "";
        let expiryBgColor = "";
        
        if (daysLeft < 0) {
          expiryText = `HSD: Đã hết hạn (${expiryDate.toLocaleDateString('vi-VN')})`;
          expiryBgColor = "var(--accent-danger)"; // Red background for expired
        } else if (daysLeft === 0) {
          expiryText = `HSD: Hết hạn hôm nay`;
          expiryBgColor = "var(--accent-danger)"; // Red background for expiring today
        } else if (daysLeft <= 7) {
          expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
          expiryBgColor = "var(--accent-danger)"; // Red background for <= 7 days
        } else {
          expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
          expiryBgColor = "var(--accent-success)"; // Green background for > 7 days
        }
        
        expiryHtml = `<div class="proxy-item-expiry" style="background-color: ${expiryBgColor}; color: #ffffff !important;">${expiryText}</div>`;
      } catch (e) {
        expiryHtml = `<div class="proxy-item-expiry" style="background-color: var(--accent-danger); color: #ffffff !important;">HSD: ${proxy.expiry}</div>`;
      }
    }
    
    return `
      <div class="proxy-item" data-index="${index}">
        <div class="proxy-item-info">
          <div class="proxy-item-title">
            <span class="proxy-item-type">${typeLabel}</span>
            <span>${proxy.nickname ? proxy.nickname : displayName}</span>
          </div>
          <div class="proxy-item-details">
            ${proxy.nickname ? `${displayName} • ` : ""}
            ${proxy.mode === "pac" ? "PAC Mode" : `Fixed Server`}
            ${proxy.username ? " • Có xác thực" : " • Không xác thực"}
          </div>
          ${expiryHtml}
        </div>
        <div class="proxy-item-actions">
          <button class="proxy-item-btn edit" data-index="${index}" title="Chỉnh sửa">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.207zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325"/>
            </svg>
          </button>
          <button class="proxy-item-btn delete" data-index="${index}" title="Xóa">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/>
              <path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join("");
  
  // Add event listeners
  proxyListEl.querySelectorAll(".proxy-item-btn.edit").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      editProxy(index);
    });
  });
  
  proxyListEl.querySelectorAll(".proxy-item-btn.delete").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      deleteProxy(index);
    });
  });
  
  // Click on proxy item to use it
  proxyListEl.querySelectorAll(".proxy-item").forEach(item => {
    item.addEventListener("click", () => {
      const index = parseInt(item.getAttribute("data-index"));
      useProxy(index);
    });
  });
}

// Toggle form visibility
function toggleProxyForm(show, editingIndex = null) {
  const form = document.getElementById("proxyConfigForm");
  const addBtn = document.getElementById("addProxyBtn");
  const formTitle = document.getElementById("formTitle");
  const saveBtnText = document.getElementById("saveBtnText");
  const editingInput = document.getElementById("editingProxyIndex");
  
  if (show) {
    form.style.display = "block";
    addBtn.style.display = "none";
    if (editingIndex !== null) {
      formTitle.textContent = "Chỉnh sửa Proxy";
      saveBtnText.textContent = "Cập nhật Proxy";
      editingInput.value = editingIndex;
      // Load proxy data
      getSavedProxies().then(proxies => {
        if (proxies[editingIndex]) {
          fillUIFromConfig(proxies[editingIndex]);
          togglePACRulesGroup();
        }
      });
    } else {
      formTitle.textContent = "Thêm Proxy mới";
      saveBtnText.textContent = "Lưu Proxy";
      editingInput.value = "";
      fillUIFromConfig({});
      togglePACRulesGroup();
    }
    // Scroll to form
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else {
    form.style.display = "none";
    addBtn.style.display = "flex";
    fillUIFromConfig({});
    editingInput.value = "";
  }
}

// Edit proxy
function editProxy(index) {
  toggleProxyForm(true, index);
}

// Delete proxy
async function deleteProxy(index) {
  if (!confirm("Bạn có chắc chắn muốn xóa proxy này?")) return;
  
  const proxies = await getSavedProxies();
  proxies.splice(index, 1);
  await chrome.storage.local.set({ savedProxies: proxies });
  await renderProxyList();
  await populateProxyDropdown();
  showNotification("success", "Đã xóa proxy.");
}

// Use proxy (fill form and switch to usage tab)
async function useProxy(index) {
  const proxies = await getSavedProxies();
  if (proxies[index]) {
    fillUIFromConfig(proxies[index]);
    // Switch to usage tab
    const usageTabBtn = document.querySelector('[data-tab="usage"]');
    if (usageTabBtn) {
      usageTabBtn.click();
    }
    showNotification("success", "Đã tải cấu hình proxy vào form.");
  }
}

function fillUIFromConfig(config) {
  document.getElementById("proxyType").value = config.type || "http";
  document.getElementById("proxyHost").value = config.host || "";
  document.getElementById("proxyPort").value = config.port || "";
  document.getElementById("proxyUser").value = config.username || "";
  document.getElementById("proxyPass").value = config.password || "";
  document.getElementById("proxyMode").value = config.mode || "fixed";
  document.getElementById("pacRules").value = config.pacRules || "";
  document.getElementById("proxyNickname").value = config.nickname || "";
  document.getElementById("proxyExpiry").value = config.expiry || "";
}

// Save/Update proxy
document.getElementById("saveProxyBtn")?.addEventListener("click", async () => {
  const config = readConfigFromUI();
  if (!validateConfig(config)) {
    return;
  }
  
  if (!config.host || !config.port) {
    showNotification("error", "Không thể lưu proxy rỗng.");
    return;
  }

  const proxies = await getSavedProxies();
  const editingIndex = document.getElementById("editingProxyIndex").value;
  
  if (editingIndex !== "") {
    // Update existing proxy
    const index = parseInt(editingIndex);
    proxies[index] = config;
    await chrome.storage.local.set({ savedProxies: proxies });
    await renderProxyList();
    await populateProxyDropdown();
    toggleProxyForm(false);
    showNotification("success", "Đã cập nhật proxy!");
  } else {
    // Add new proxy
  const newProxyId = `${config.host}:${config.port}:${config.username}`;

    if (!proxies.some((p) => `${p.host}:${p.port}:${p.username}` === newProxyId)) {
    proxies.push(config);
    await chrome.storage.local.set({ savedProxies: proxies });
      await renderProxyList();
      await populateProxyDropdown();
      toggleProxyForm(false);
    showNotification("success", "Đã lưu cấu hình proxy!");
  } else {
    showNotification("error", "Proxy này đã được lưu.");
  }
  }
});

// Toggle form buttons
document.getElementById("addProxyBtn")?.addEventListener("click", () => {
  toggleProxyForm(true);
});

document.getElementById("closeFormBtn")?.addEventListener("click", () => {
  toggleProxyForm(false);
});

document.getElementById("cancelFormBtn")?.addEventListener("click", () => {
  toggleProxyForm(false);
});

// ===== GÁN SỰ KIỆN CHO CÁC NÚT CHÍNH =====
// (Event listeners được định nghĩa ở dưới sau khi toggleConnectedUI được định nghĩa)

document
  .getElementById("refreshSites")
  ?.addEventListener("click", refreshSites);

// ===== KHỞI ĐỘNG HA-StealthProxy =====
(async () => {
  try {
    const data = await chrome.storage.local.get([
      "proxyEnabled",
      "proxyConfig",
      "lastGeo",
    ]);
    if (data.proxyEnabled && data.proxyConfig) {
      if (data.lastGeo) updateGeoUI(data.lastGeo);
      updatePing();
    } else {
      updateGeoUI({ lat: NaN, lon: NaN, countryCode: null });
      setPing(-1);
    }
    refreshSites();
    renderProxyList(); // Tải danh sách proxy đã lưu khi mở popup
    populateProxyDropdown(); // Populate dropdown ở tab Bắt đầu
  } catch (e) {
    console.error("Failed to restore UI state:", e);
  }
})();

setInterval(updatePing, 15000);
// ===== NÚT LÀM MỚI PING =====
function setupRefreshPingBtn(btnId) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  
  btn.addEventListener("click", async () => {
    const icon = btn.querySelector("svg");
    if (icon) {
    icon.style.transition = "transform 0.8s ease";
    icon.style.transform = "rotate(360deg)";
    }
    await updatePing();
    if (icon) {
    setTimeout(() => {
      icon.style.transform = "rotate(0deg)";
    }, 800);
    }
  });
}

// Setup both refresh ping buttons
setupRefreshPingBtn("refreshPingBtn");
setupRefreshPingBtn("refreshPingBtnConnected");
let connectionStartTime = null;
let connectionTimer = null;

async function updateConnectedViewInfo(config, proxyWorking = null) {
  // Update proxy info
  const proxyIPEl = document.getElementById("connectedProxyIP");
  const proxyPortEl = document.getElementById("connectedProxyPort");
  const proxyCountryEl = document.getElementById("connectedProxyCountry");
  const proxyExpiryEl = document.getElementById("connectedProxyExpiry");
  const ruleConfigSection = document.getElementById("connectedRuleConfigSection");
  const ruleConfigNameEl = document.getElementById("connectedRuleConfigName");
  const proxyNotWorkingAlert = document.getElementById("proxyNotWorkingAlert");
  
  if (config) {
    // Update IP
    if (proxyIPEl) {
      proxyIPEl.textContent = config.host || "–";
    }
    
    // Update Port
    if (proxyPortEl) {
      proxyPortEl.textContent = config.port ? String(config.port) : "–";
    }
    
    // Update Country - get from lastGeo
    if (proxyCountryEl) {
      try {
        const data = await chrome.storage.local.get(["lastGeo"]);
        if (data.lastGeo && data.lastGeo.countryCode) {
          const countryCode = data.lastGeo.countryCode;
          // Convert country code to country name (simple mapping for common countries)
          const countryNames = {
            'US': 'United States', 'GB': 'United Kingdom', 'CA': 'Canada', 'AU': 'Australia',
            'VN': 'Vietnam', 'TH': 'Thailand', 'ID': 'Indonesia', 'MY': 'Malaysia',
            'SG': 'Singapore', 'PH': 'Philippines', 'JP': 'Japan', 'KR': 'South Korea',
            'CN': 'China', 'TW': 'Taiwan', 'HK': 'Hong Kong',
            'DE': 'Germany', 'FR': 'France', 'ES': 'Spain', 'IT': 'Italy',
            'NL': 'Netherlands', 'BE': 'Belgium', 'CH': 'Switzerland', 'AT': 'Austria',
            'PL': 'Poland', 'CZ': 'Czech Republic', 'SE': 'Sweden', 'NO': 'Norway',
            'DK': 'Denmark', 'FI': 'Finland', 'IE': 'Ireland', 'PT': 'Portugal',
            'GR': 'Greece', 'RU': 'Russia', 'TR': 'Turkey', 'BR': 'Brazil',
            'MX': 'Mexico', 'AR': 'Argentina', 'CL': 'Chile', 'CO': 'Colombia',
            'IN': 'India', 'PK': 'Pakistan', 'BD': 'Bangladesh', 'SA': 'Saudi Arabia',
            'AE': 'United Arab Emirates', 'IL': 'Israel', 'EG': 'Egypt', 'ZA': 'South Africa',
            'NG': 'Nigeria', 'KE': 'Kenya', 'NZ': 'New Zealand'
          };
          const flag = flagEmoji(countryCode);
          const countryName = countryNames[countryCode] || countryCode;
          if (proxyCountryEl) {
            proxyCountryEl.innerHTML = `<span class="flag">${flag}</span> <span>${countryName}</span>`;
          }
        } else {
          proxyCountryEl.textContent = "–";
        }
      } catch (e) {
        console.error("Failed to get country:", e);
        proxyCountryEl.textContent = "–";
      }
    }
    
    // Update Expiry Date (HSD)
    if (proxyExpiryEl) {
      if (config.expiry) {
        try {
          const expiryDate = new Date(config.expiry);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          expiryDate.setHours(0, 0, 0, 0);
          const daysLeft = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
          let expiryText = "";
          let expiryBgColor = "";
          
          if (daysLeft < 0) {
            expiryText = `HSD: Đã hết hạn (${expiryDate.toLocaleDateString('vi-VN')})`;
            expiryBgColor = "var(--accent-danger)"; // Red background for expired
          } else if (daysLeft === 0) {
            expiryText = `HSD: Hết hạn hôm nay`;
            expiryBgColor = "var(--accent-danger)"; // Red background for expiring today
          } else if (daysLeft <= 7) {
            expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
            expiryBgColor = "var(--accent-danger)"; // Red background for <= 7 days
          } else {
            expiryText = `HSD: Còn ${daysLeft} ngày (${expiryDate.toLocaleDateString('vi-VN')})`;
            expiryBgColor = "var(--accent-success)"; // Green background for > 7 days
          }
          
          if (proxyExpiryEl) {
            proxyExpiryEl.innerHTML = `<div class="proxy-item-expiry" style="background-color: ${expiryBgColor}; color: #ffffff !important;">${expiryText}</div>`;
            proxyExpiryEl.style.display = "block";
          }
        } catch (e) {
          if (proxyExpiryEl) {
            proxyExpiryEl.innerHTML = `<div class="proxy-item-expiry" style="background-color: var(--accent-danger); color: #ffffff !important;">HSD: ${config.expiry}</div>`;
            proxyExpiryEl.style.display = "block";
          }
        }
      } else {
        if (proxyExpiryEl) {
          proxyExpiryEl.style.display = "none";
        }
      }
    }
    
    // Show rule config if applied - check from config first, then from selectedRuleConfigForUsage
    const ruleConfigName = config.ruleConfigName || (selectedRuleConfigForUsage && selectedRuleConfigForUsage.name);
    const useRuleConfig = config.useRuleConfig !== undefined ? config.useRuleConfig : 
                         (document.getElementById("useRuleConfigCheckbox")?.checked && selectedRuleConfigForUsage);
    
    if (useRuleConfig && ruleConfigName) {
      if (ruleConfigSection) ruleConfigSection.style.display = "block";
      if (ruleConfigNameEl) ruleConfigNameEl.textContent = ruleConfigName;
    } else {
      if (ruleConfigSection) ruleConfigSection.style.display = "none";
    }
    
    // Update proxy status warnings
    if (proxyWorking === false) {
      // Proxy không hoạt động
      if (proxyNotWorkingAlert) proxyNotWorkingAlert.style.display = "block";
    } else {
      // Proxy hoạt động hoặc chưa biết - ẩn cảnh báo
      if (proxyNotWorkingAlert) proxyNotWorkingAlert.style.display = "none";
    }
  }
}

function updateConnectionTime() {
  const timeEl = document.getElementById("connectedTime");
  if (!timeEl || !connectionStartTime) return;
  
  const elapsed = Math.floor((Date.now() - connectionStartTime) / 1000);
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  
  if (minutes > 0) {
    timeEl.textContent = `Đã kết nối ${minutes}p ${seconds}s`;
  } else {
    timeEl.textContent = `Đã kết nối ${seconds}s`;
  }
}

function startConnectionTimer() {
  connectionStartTime = Date.now();
  updateConnectionTime();
  connectionTimer = setInterval(updateConnectionTime, 1000);
}

function stopConnectionTimer() {
  if (connectionTimer) {
    clearInterval(connectionTimer);
    connectionTimer = null;
  }
  connectionStartTime = null;
  const timeEl = document.getElementById("connectedTime");
  if (timeEl) timeEl.textContent = "–";
}

async function toggleConnectedUI(isConnected, config = null, proxyWorking = null) {
  const connectedView = document.getElementById("connectedView");
  const statusBarSection = document.getElementById("statusBarSection");
  const proxySelectionSection = document.getElementById("proxySelectionSection");
  const ruleConfigSelectionSection = document.getElementById("ruleConfigSelectionSection");
  const proxyNotWorkingAlert = document.getElementById("proxyNotWorkingAlert");

  const connectButtonSection = document.getElementById("connectButtonSection");
  const enableBtn = document.getElementById("enableBtn");

  if (isConnected) {
    statusBarSection.style.display = "none";
    proxySelectionSection.style.display = "none";
    if (ruleConfigSelectionSection) ruleConfigSelectionSection.style.display = "none";
    if (connectButtonSection) connectButtonSection.style.display = "none";
    connectedView.style.display = "block";
    
    // Update connected view info with proxy status
    if (config) {
      await updateConnectedViewInfo(config, proxyWorking);
    }
    
    // Start connection timer
    startConnectionTimer();
    
    // Auto switch to usage tab when connected
    const usageTabBtn = document.querySelector('[data-tab="usage"]');
    if (usageTabBtn && !usageTabBtn.classList.contains("active")) {
      usageTabBtn.click();
    }
  } else {
    statusBarSection.style.display = "block";
    proxySelectionSection.style.display = "block";
    
    // Only show Rule Config section if checkbox is checked
    const useRuleConfigCheckbox = document.getElementById("useRuleConfigCheckbox");
    const useRuleConfig = useRuleConfigCheckbox && useRuleConfigCheckbox.checked;
    if (ruleConfigSelectionSection) {
      ruleConfigSelectionSection.style.display = useRuleConfig ? "" : "none";
    }
    
    if (connectButtonSection) connectButtonSection.style.display = "block";
    connectedView.style.display = "none";
    if (enableBtn) enableBtn.style.display = "flex";
    
    // Hide warnings
    if (proxyNotWorkingAlert) proxyNotWorkingAlert.style.display = "none";
    
    // Stop connection timer
    stopConnectionTimer();
  }
}

// Toggle PAC Rules group visibility based on mode
function togglePACRulesGroup() {
  const proxyMode = document.getElementById("proxyMode").value;
  const pacRulesGroup = document.getElementById("pacRulesGroup");
  const hostField = document.getElementById("proxyHost").closest(".field");
  const portField = document.getElementById("proxyPort").closest(".field");
  
  if (proxyMode === "pac") {
    pacRulesGroup.style.display = "block";
    hostField.style.display = "none";
    portField.style.display = "none";
  } else {
    pacRulesGroup.style.display = "none";
    hostField.style.display = "";
    portField.style.display = "";
  }
}

// Initialize PAC rules toggle
document.getElementById("proxyMode")?.addEventListener("change", togglePACRulesGroup);

// Import ShadowRocket config
document.getElementById("importShadowRocketBtn")?.addEventListener("click", () => {
  document.getElementById("shadowRocketFileInput")?.click();
});

document.getElementById("shadowRocketFileInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    const text = await file.text();
    
    // Get current proxy config from form
    const currentConfig = readConfigFromUI();
    
    if (!currentConfig.host || !currentConfig.port) {
      showNotification("error", "Vui lòng điền Host và Port trước khi import config.");
      return;
    }
    
    // Parse ShadowRocket config and generate PAC
    const pacScript = parseShadowRocketToPAC(text, {
      type: currentConfig.type || 'http',
      host: currentConfig.host,
      port: currentConfig.port
    });
    
    // Fill PAC rules
    document.getElementById("pacRules").value = pacScript;
    
    // Switch to PAC mode if not already
    if (document.getElementById("proxyMode").value !== "pac") {
      document.getElementById("proxyMode").value = "pac";
      togglePACRulesGroup();
    }
    
    showNotification("success", "Đã import ShadowRocket config và tạo PAC script!");
    
    // Reset file input
    e.target.value = "";
  } catch (error) {
    console.error("Failed to import ShadowRocket config:", error);
    showNotification("error", "Lỗi khi import config: " + error.message);
  }
});

// Handle proxy selection in usage tab
document.getElementById("selectedProxyUsage")?.addEventListener("change", async (e) => {
  const selectedIndex = e.target.value;
  if (selectedIndex === "") {
    selectedProxyForUsage = null;
    hideSelectedProxyInfo();
    return;
  }
  
  const proxies = await getSavedProxies();
  const selectedProxy = proxies[parseInt(selectedIndex)];
  if (selectedProxy) {
    selectedProxyForUsage = selectedProxy;
    showSelectedProxyInfo(selectedProxy);
    // Also fill the form in config tab (for compatibility)
    fillUIFromConfig(selectedProxy);
  }
});

// Khi nhấn nút bật proxy
document.getElementById("enableBtn")?.addEventListener("click", async () => {
  // Ưu tiên sử dụng proxy đã chọn từ dropdown, nếu không có thì đọc từ form
  let config = selectedProxyForUsage || readConfigFromUI();
  
  if (!validateConfig(config)) {
    if (!selectedProxyForUsage) {
      showNotification("error", "Vui lòng chọn proxy từ danh sách hoặc điền thông tin proxy.");
    }
    return;
  }
  
  // Kiểm tra checkbox "Sử dụng Rule Config"
  const useRuleConfigCheckbox = document.getElementById("useRuleConfigCheckbox");
  const useRuleConfig = useRuleConfigCheckbox && useRuleConfigCheckbox.checked;
  
  // Nếu checkbox được tích và có Rule Config được chọn, áp dụng PAC rules
  if (useRuleConfig && selectedRuleConfigForUsage && selectedRuleConfigForUsage.pacRules) {
    config.mode = "pac";
    // Replace proxy trong PAC script với proxy hiện tại
    let pacRules = selectedRuleConfigForUsage.pacRules;
    
    // Extract proxy string pattern và replace với proxy hiện tại
    const proxyType = (config.type || 'http').toLowerCase();
    const proxyHost = config.host || '127.0.0.1';
    const proxyPort = config.port || 8080;
    
    // Convert proxy type to PAC format (standard PAC uses PROXY for HTTP/HTTPS)
    let pacProxyType;
    if (proxyType === 'http' || proxyType === 'https') {
      pacProxyType = 'PROXY'; // Standard PAC format for HTTP/HTTPS
    } else if (proxyType === 'socks5' || proxyType === 'socks') {
      pacProxyType = 'SOCKS5';
    } else {
      pacProxyType = 'PROXY'; // Default
    }
    
    const newProxyString = `${pacProxyType} ${proxyHost}:${proxyPort}`;
    
    // Replace proxy string trong PAC script - cần replace tất cả các occurrence
    // Match pattern: PROXY host:port (có thể có quotes hoặc không)
    // Pattern regex: (quote?)(PROXY|HTTP|HTTPS|SOCKS5)\s+host:port(quote?)
    
    // First pass: Replace with quotes
    pacRules = pacRules.replace(/(['"])(PROXY|HTTP|HTTPS|SOCKS5)\s+[\d\.a-zA-Z\-]+:\d+\1/g, (match, quote, type) => {
      return `${quote}${newProxyString}${quote}`;
    });
    
    // Second pass: Replace without quotes (but not already replaced ones)
    pacRules = pacRules.replace(/\b(PROXY|HTTP|HTTPS|SOCKS5)\s+[\d\.a-zA-Z\-]+:\d+\b/g, (match) => {
      // Check if this match is already inside quotes (already replaced)
      const index = pacRules.indexOf(match);
      const beforeMatch = pacRules.substring(Math.max(0, index - 10), index);
      const afterMatch = pacRules.substring(index + match.length, index + match.length + 10);
      
      // If surrounded by quotes, skip (already replaced)
      if ((beforeMatch.includes("'") || beforeMatch.includes('"')) && 
          (afterMatch.includes("'") || afterMatch.includes('"'))) {
        return match; // Keep original
      }
      
      return newProxyString;
    });
    
    // Third pass: Ensure all return statements have the correct proxy string
    pacRules = pacRules.replace(/return\s+(['"]?)(PROXY|HTTP|HTTPS|SOCKS5)\s+[\d\.a-zA-Z\-]+:\d+\1/g, (match, quote, type) => {
      return `return ${quote ? quote : "'"}${newProxyString}${quote ? quote : "'"}`;
    });
    
    // Debug: Log để kiểm tra
    console.log('[HA-StealthProxy] Replacing proxy in PAC script');
    console.log('[HA-StealthProxy] New proxy string:', newProxyString);
    console.log('[HA-StealthProxy] PAC script preview:', pacRules.substring(0, 500));
    
    // Verify replacement happened
    const proxyStringCount = (pacRules.match(new RegExp(newProxyString.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (proxyStringCount === 0) {
      console.warn('[HA-StealthProxy] ⚠️ Proxy string replacement may have failed!');
      console.warn('[HA-StealthProxy] PAC script may still contain old proxy string');
      console.warn('[HA-StealthProxy] PAC script sample:', pacRules.substring(0, 1000));
    } else {
      console.log('[HA-StealthProxy] ✅ Proxy string successfully replaced in PAC script');
      console.log('[HA-StealthProxy] Proxy string occurrences:', proxyStringCount);
      
      // Verify PAC script syntax
      if (!pacRules.includes('function FindProxyForURL')) {
        console.warn('[HA-StealthProxy] ⚠️ PAC script missing FindProxyForURL function!');
      }
      if (!pacRules.includes('return')) {
        console.warn('[HA-StealthProxy] ⚠️ PAC script missing return statements!');
      }
    }
    
    config.pacRules = pacRules;
    // Lưu tên Rule Config để hiển thị sau này
    config.ruleConfigName = selectedRuleConfigForUsage.name;
    config.useRuleConfig = true;
  } else {
    // Không sử dụng Rule Config
    config.useRuleConfig = false;
    config.ruleConfigName = null;
  }
  
  const enableBtn = document.getElementById("enableBtn");
  const originalHTML = enableBtn ? enableBtn.innerHTML : "";
  
  try {
    // Show loading state
    if (enableBtn) {
      enableBtn.classList.add("loading");
      enableBtn.disabled = true;
    }
    
    // Show connected view với trạng thái "Đang kiểm tra..."
    await toggleConnectedUI(true, config, null); // null = đang kiểm tra
    
    await chrome.storage.local.set({ proxyConfig: config, proxyEnabled: true });
    const response = await chrome.runtime.sendMessage({
      type: "enableProxy",
      cfg: config,
    });
    
    if (response?.ok) {
      if (response.proxyWorking === false && config.mode !== "pac") {
        // Proxy không hoạt động - đã block internet (chỉ cho fixed server mode)
        showNotification("warning", "⚠️ Proxy không hoạt động - Internet đã bị block để tránh fallback về DIRECT");
        console.warn("⚠️ Proxy không hoạt động - Internet đã bị block");
      } else {
        if (config.mode === "pac") {
          showNotification("success", "Đã bật Proxy & Fake Location với PAC Rule!");
          // For PAC mode, don't show proxy warning even if proxyWorking is false
          // PAC scripts are evaluated by Chrome and may work even if test fails
        } else {
      showNotification("success", "Đã bật Proxy & Fake Location!");
        }
      }
      
      // For PAC mode, always set proxyWorking to true to avoid blocking
      const proxyWorkingStatus = config.mode === "pac" ? true : response.proxyWorking;
      
      await toggleConnectedUI(true, config, proxyWorkingStatus);
      if (response.geo) updateGeoUI(response.geo);
      if (typeof response.latency === "number") setPing(response.latency);
      
      if (response.proxyWarning && config.mode !== "pac") {
        console.warn("⚠️", response.proxyWarning);
      }
      
      if (response.actualIP) {
        console.log("🌐 IP hiện tại qua proxy:", response.actualIP);
        // Check if IP matches proxy host for PAC mode
        if (config.mode === "pac" && config.host && response.actualIP !== config.host) {
          console.warn("⚠️ PAC mode: IP không khớp với proxy host. Có thể Chrome đang fallback về DIRECT.");
          console.warn("⚠️ Expected IP:", config.host, "Actual IP:", response.actualIP);
        }
      }
    } else {
      // Proxy failed to apply
      const errorMsg = response?.error || "Không thể áp dụng proxy settings. Vui lòng kiểm tra lại thông tin proxy.";
      showNotification("error", errorMsg);
      console.error("Proxy enable failed:", response);
      
      // Reset proxy enabled state
      await chrome.storage.local.set({ proxyEnabled: false });
      await toggleConnectedUI(false);
    }
  } catch (e) {
    console.error("Failed to enable proxy:", e);
    showNotification("error", "Lỗi khi bật proxy: " + (e.message || "Xem console để biết chi tiết."));
    await toggleConnectedUI(false);
  } finally {
    // Remove loading state
    if (enableBtn) {
      enableBtn.classList.remove("loading");
      enableBtn.disabled = false;
      enableBtn.innerHTML = originalHTML;
    }
  }
});

// Disable button handler (duplicate removed, using disableAllProxy function below)

// Khi nhấn “Tắt tất cả” hoặc “Tắt kết nối”
async function disableAllProxy() {
  try {
    await chrome.storage.local.set({ proxyEnabled: false });
    await chrome.runtime.sendMessage({ type: "disableProxy" });
    showNotification("success", "Đã tắt Proxy & Location.");
    updateGeoUI({ lat: NaN, lon: NaN, countryCode: null });
    setPing(-1);
    await toggleConnectedUI(false);
    // Reset selected proxy
    selectedProxyForUsage = null;
    const dropdown = document.getElementById("selectedProxyUsage");
    if (dropdown) {
      dropdown.value = "";
    }
    hideSelectedProxyInfo();
    
    // Reset selected rule config
    selectedRuleConfigForUsage = null;
    const ruleConfigDropdown = document.getElementById("selectedRuleConfigUsage");
    if (ruleConfigDropdown) {
      ruleConfigDropdown.value = "";
    }
    hideSelectedRuleConfigInfo();
  } catch (e) {
    console.error("Failed to disable proxy:", e);
  }
}

document
  .getElementById("disconnectBtn")
  ?.addEventListener("click", disableAllProxy);

// Khi mở popup kiểm tra trạng thái
(async () => {
  try {
    // Sync icon state khi mở popup để đảm bảo icon hiển thị đúng
    try {
      await chrome.runtime.sendMessage({ type: 'syncIcon' });
    } catch(e) {}
    
    const data = await chrome.storage.local.get([
      "proxyEnabled",
      "proxyConfig",
      "lastGeo",
    ]);
    
    // Restore proxy config to form if exists
    if (data.proxyConfig) {
      fillUIFromConfig(data.proxyConfig);
      togglePACRulesGroup();
    }
    
    refreshSites();
    renderProxyList();
    populateProxyDropdown();
    renderRuleConfigList();
    await populateRuleConfigDropdown();
    
    
    // Restore selected Rule Config if proxy is using it
    if (data.proxyConfig && data.proxyConfig.useRuleConfig && data.proxyConfig.ruleConfigName) {
      const ruleConfigs = await getSavedRuleConfigs();
      const matchingRuleConfig = ruleConfigs.find(rc => rc.name === data.proxyConfig.ruleConfigName);
      if (matchingRuleConfig) {
        selectedRuleConfigForUsage = matchingRuleConfig;
        // Set checkbox và dropdown
        const useRuleConfigCheckbox = document.getElementById("useRuleConfigCheckbox");
        const ruleConfigDropdown = document.getElementById("selectedRuleConfigUsage");
        if (useRuleConfigCheckbox) {
          useRuleConfigCheckbox.checked = true;
          // Trigger change event to show Rule Config section
          useRuleConfigCheckbox.dispatchEvent(new Event('change'));
        }
        if (ruleConfigDropdown) {
          const ruleConfigIndex = ruleConfigs.findIndex(rc => rc.name === data.proxyConfig.ruleConfigName);
          if (ruleConfigIndex !== -1) {
            ruleConfigDropdown.value = ruleConfigIndex;
            showSelectedRuleConfigInfo(matchingRuleConfig);
          }
        }
      }
    }
    
    const proxyWorking = data.proxyWorking !== undefined ? data.proxyWorking : null;
    await toggleConnectedUI(!!data.proxyEnabled, data.proxyConfig, proxyWorking);
    if (data.proxyEnabled && data.lastGeo) {
      updateGeoUI(data.lastGeo);
      updatePing();
      if (data.proxyConfig) {
        await updateConnectedViewInfo(data.proxyConfig, proxyWorking);
      }
    } else {
      updateGeoUI({ lat: NaN, lon: NaN, countryCode: null });
      setPing(-1);
    }
  } catch (e) {
    console.error("Failed to restore UI state:", e);
  }
})();

// ===== TEST PAC RULE =====
/**
 * Test PAC script to see if a URL will go through proxy
 * @param {string} pacScript - PAC script content
 * @param {string} testUrl - URL to test (e.g., "https://example.com")
 * @returns {string} "PROXY" or "DIRECT"
 */
function testPACRule(pacScript, testUrl) {
  try {
    const url = new URL(testUrl);
    const host = url.hostname;
    
    // Extract domain lists from PAC script using regex
    const domainExactMatch = pacScript.match(/const domainExact = (\[.*?\]);/s);
    const domainSuffixesMatch = pacScript.match(/const domainSuffixes = (\[.*?\]);/s);
    const domainKeywordsMatch = pacScript.match(/const domainKeywords = (\[.*?\]);/s);
    
    let domainExact = [];
    let domainSuffixes = [];
    let domainKeywords = [];
    
    if (domainExactMatch) {
      try {
        domainExact = JSON.parse(domainExactMatch[1]);
      } catch(e) {}
    }
    
    if (domainSuffixesMatch) {
      try {
        domainSuffixes = JSON.parse(domainSuffixesMatch[1]);
      } catch(e) {}
    }
    
    if (domainKeywordsMatch) {
      try {
        domainKeywords = JSON.parse(domainKeywordsMatch[1]);
      } catch(e) {}
    }
    
    const hostLower = host.toLowerCase();
    const urlLower = testUrl.toLowerCase();
    
    // Check exact domain match
    for (let i = 0; i < domainExact.length; i++) {
      if (hostLower === domainExact[i].toLowerCase()) {
        return "PROXY";
      }
    }
    
    // Check domain suffix match
    for (let i = 0; i < domainSuffixes.length; i++) {
      const suffix = domainSuffixes[i].toLowerCase();
      if (hostLower === suffix || hostLower.endsWith('.' + suffix)) {
        return "PROXY";
      }
    }
    
    // Check domain keyword match
    for (let i = 0; i < domainKeywords.length; i++) {
      const keyword = domainKeywords[i].toLowerCase();
      if (hostLower.indexOf(keyword) !== -1) {
        return "PROXY";
      }
    }
    
    // Check URL keyword match
    for (let i = 0; i < domainKeywords.length; i++) {
      const keyword = domainKeywords[i].toLowerCase();
      if (urlLower.indexOf(keyword) !== -1) {
        return "PROXY";
      }
    }
    
    return "DIRECT";
  } catch (e) {
    console.error("Error testing PAC rule:", e);
    return "ERROR: " + e.message;
  }
}

// ===== CHỨC NĂNG QUẢN LÝ RULE CONFIG =====

// Render Rule Config list
async function renderRuleConfigList() {
  const ruleConfigs = await getSavedRuleConfigs();
  const ruleConfigListEl = document.getElementById("ruleConfigList");
  
  if (!ruleConfigListEl) return;
  
  if (ruleConfigs.length === 0) {
    ruleConfigListEl.innerHTML = `
      <div class="proxy-list-empty">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="currentColor" viewBox="0 0 16 16" class="empty-icon">
          <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h11A1.5 1.5 0 0 1 15 2.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 13.5zm1.5-.5a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h11a.5.5 0 0 0 .5-.5V2.5a.5.5 0 0 0-.5-.5z"/>
          <path d="M2 2h12v12H2zm2 1v10h8V3zm1 1h6v1H5zm0 2h6v1H5zm0 2h6v1H5zm0 2h4v1H5z"/>
        </svg>
        <p class="empty-text">Chưa có Rule Config nào được lưu</p>
      </div>
    `;
    return;
  }
  
  ruleConfigListEl.innerHTML = ruleConfigs.map((ruleConfig, index) => {
    const pacPreview = ruleConfig.pacRules ? ruleConfig.pacRules.substring(0, 50) + "..." : "Không có PAC rules";
    
    return `
      <div class="proxy-item" data-index="${index}">
        <div class="proxy-item-info">
          <div class="proxy-item-title">
            <span class="proxy-item-type">RULE</span>
            ${ruleConfig.name || "Unnamed Rule"}
          </div>
          <div class="proxy-item-details">
            ${pacPreview}
          </div>
        </div>
        <div class="proxy-item-actions">
          <button class="proxy-item-btn edit-rule-btn" data-index="${index}" title="Chỉnh sửa">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
              <path d="M12.854.146a.5.5 0 0 0-.707 0L10.5 1.793 14.207 5.5l1.647-1.646a.5.5 0 0 0 0-.708zm.646 6.061L9.793 2.5 3.293 9H3.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.207zm-7.468 7.468A.5.5 0 0 1 6 13.5V13h-.5a.5.5 0 0 1-.5-.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.5-.5V10h-.5a.5.5 0 0 1-.175-.032l-.179.178a.5.5 0 0 0-.11.168l-2 5a.5.5 0 0 0 .65.65l5-2a.5.5 0 0 0 .168-.11z"/>
            </svg>
          </button>
          <button class="proxy-item-btn delete-rule-btn" data-index="${index}" title="Xóa">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
              <path d="M2.5 1a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1H3v9a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4h.5a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zm3 4a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7A.5.5 0 0 1 5.5 5m5 0a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 .5-.5M4.5 5a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 .5-.5"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join("");
  
  // Add event listeners for edit and delete buttons
  ruleConfigListEl.querySelectorAll(".edit-rule-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      editRuleConfig(index);
    });
  });
  
  ruleConfigListEl.querySelectorAll(".delete-rule-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      deleteRuleConfig(index);
    });
  });
}

// Populate Rule Config dropdown for usage tab
async function populateRuleConfigDropdown() {
  const ruleConfigs = await getSavedRuleConfigs();
  const dropdown = document.getElementById("selectedRuleConfigUsage");
  
  if (!dropdown) return;
  
  dropdown.innerHTML = '<option value="">-- Chọn Rule Config (tùy chọn) --</option>';
  
  ruleConfigs.forEach((ruleConfig, index) => {
    const displayName = ruleConfig.name || `Rule Config ${index + 1}`;
    const option = new Option(displayName, index);
    dropdown.add(option);
  });
}

// Show selected Rule Config info
function showSelectedRuleConfigInfo(ruleConfig) {
  const infoSection = document.getElementById("selectedRuleConfigInfo");
  const nameEl = document.getElementById("selectedRuleConfigName");
  
  if (!infoSection || !ruleConfig) return;
  
  nameEl.textContent = ruleConfig.name || "Unnamed Rule";
  infoSection.style.display = "block";
}

// Hide selected Rule Config info
function hideSelectedRuleConfigInfo() {
  const infoSection = document.getElementById("selectedRuleConfigInfo");
  if (infoSection) {
    infoSection.style.display = "none";
  }
}

// Toggle Rule Config form
function toggleRuleConfigForm(show, editingIndex = null) {
  const form = document.getElementById("ruleConfigForm");
  if (!form) return;
  
  if (show) {
    form.style.display = "block";
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
    
    const formTitle = document.getElementById("ruleConfigFormTitle");
    const saveBtnText = document.getElementById("saveRuleConfigBtnText");
    const editingInput = document.getElementById("editingRuleConfigIndex");
    
    if (editingIndex !== null) {
      formTitle.textContent = "Chỉnh sửa Rule Config";
      saveBtnText.textContent = "Cập nhật Rule Config";
      editingInput.value = editingIndex;
      // Load rule config data
      getSavedRuleConfigs().then(ruleConfigs => {
        if (ruleConfigs[editingIndex]) {
          document.getElementById("ruleConfigName").value = ruleConfigs[editingIndex].name || "";
          document.getElementById("ruleConfigPACRules").value = ruleConfigs[editingIndex].pacRules || "";
        }
      });
    } else {
      formTitle.textContent = "Thêm Rule Config mới";
      saveBtnText.textContent = "Lưu Rule Config";
      editingInput.value = "";
      // Clear form
      document.getElementById("ruleConfigName").value = "";
      document.getElementById("ruleConfigPACRules").value = "";
    }
  } else {
    form.style.display = "none";
  }
}

// Edit Rule Config
function editRuleConfig(index) {
  toggleRuleConfigForm(true, index);
}

// Delete Rule Config
async function deleteRuleConfig(index) {
  if (!confirm("Bạn có chắc chắn muốn xóa Rule Config này?")) return;
  
  const ruleConfigs = await getSavedRuleConfigs();
  ruleConfigs.splice(index, 1);
  await chrome.storage.local.set({ savedRuleConfigs: ruleConfigs });
  await renderRuleConfigList();
  await populateRuleConfigDropdown();
  showNotification("success", "Đã xóa Rule Config.");
}

// Toggle Rule Config section visibility based on checkbox
document.getElementById("useRuleConfigCheckbox")?.addEventListener("change", (e) => {
  const ruleConfigSelectionSection = document.getElementById("ruleConfigSelectionSection");
  const isChecked = e.target.checked;
  
  // Show/hide entire Rule Config selection card
  if (ruleConfigSelectionSection) {
    ruleConfigSelectionSection.style.display = isChecked ? "" : "none";
  }
  
  // Clear selection if unchecked
  if (!isChecked) {
    selectedRuleConfigForUsage = null;
    const ruleConfigDropdown = document.getElementById("selectedRuleConfigUsage");
    const ruleConfigInfo = document.getElementById("selectedRuleConfigInfo");
    if (ruleConfigDropdown) {
      ruleConfigDropdown.value = "";
    }
    if (ruleConfigInfo) {
      ruleConfigInfo.style.display = "none";
    }
  }
});

// Handle Rule Config selection in usage tab
document.getElementById("selectedRuleConfigUsage")?.addEventListener("change", async (e) => {
  const selectedIndex = e.target.value;
  if (selectedIndex === "") {
    selectedRuleConfigForUsage = null;
    hideSelectedRuleConfigInfo();
    return;
  }
  
  const ruleConfigs = await getSavedRuleConfigs();
  const selectedRuleConfig = ruleConfigs[parseInt(selectedIndex)];
  if (selectedRuleConfig) {
    selectedRuleConfigForUsage = selectedRuleConfig;
    showSelectedRuleConfigInfo(selectedRuleConfig);
  }
});

// Toggle form buttons
document.getElementById("addRuleConfigBtn")?.addEventListener("click", () => {
  toggleRuleConfigForm(true);
});

document.getElementById("closeRuleConfigFormBtn")?.addEventListener("click", () => {
  toggleRuleConfigForm(false);
});

document.getElementById("cancelRuleConfigFormBtn")?.addEventListener("click", () => {
  toggleRuleConfigForm(false);
});

// Save/Update Rule Config
document.getElementById("saveRuleConfigBtn")?.addEventListener("click", async () => {
  const name = document.getElementById("ruleConfigName").value.trim();
  const pacRules = document.getElementById("ruleConfigPACRules").value.trim();
  
  if (!name) {
    showNotification("error", "Vui lòng nhập tên Rule Config.");
    return;
  }
  
  if (!pacRules) {
    showNotification("error", "Vui lòng nhập PAC Rules.");
    return;
  }
  
  const ruleConfig = { name, pacRules };
  const ruleConfigs = await getSavedRuleConfigs();
  const editingIndex = document.getElementById("editingRuleConfigIndex").value;
  
  if (editingIndex !== "") {
    // Update existing rule config
    const index = parseInt(editingIndex);
    ruleConfigs[index] = ruleConfig;
    await chrome.storage.local.set({ savedRuleConfigs: ruleConfigs });
    await renderRuleConfigList();
    await populateRuleConfigDropdown();
    toggleRuleConfigForm(false);
    showNotification("success", "Đã cập nhật Rule Config!");
  } else {
    // Add new rule config
    ruleConfigs.push(ruleConfig);
    await chrome.storage.local.set({ savedRuleConfigs: ruleConfigs });
    await renderRuleConfigList();
    await populateRuleConfigDropdown();
    toggleRuleConfigForm(false);
    showNotification("success", "Đã lưu Rule Config!");
  }
});

// Import ShadowRocket for Rule Config
document.getElementById("importShadowRocketForRuleBtn")?.addEventListener("click", () => {
  document.getElementById("shadowRocketFileInputForRule")?.click();
});

document.getElementById("shadowRocketFileInputForRule")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    const text = await file.text();
    
    // Get proxy config from selected proxy or form
    const currentConfig = selectedProxyForUsage || readConfigFromUI();
    
    // For Rule Config, we can use a placeholder proxy if none is selected
    // The proxy will be replaced when actually using the Rule Config
    const proxyConfig = {
      type: currentConfig.type || 'http',
      host: currentConfig.host || '127.0.0.1',
      port: currentConfig.port || 8080
    };
    
    // Parse ShadowRocket config and generate PAC
    const pacScript = parseShadowRocketToPAC(text, proxyConfig);
    
    // Verify PAC script was generated
    if (!pacScript || pacScript.trim() === "") {
      showNotification("error", "Không thể tạo PAC script từ file config.");
      e.target.value = "";
      return;
    }
    
    // Fill PAC rules
    const pacRulesTextarea = document.getElementById("ruleConfigPACRules");
    if (pacRulesTextarea) {
      pacRulesTextarea.value = pacScript;
      
      // Verify the value was set
      if (pacRulesTextarea.value.trim() === "") {
        console.error("Failed to set PAC rules in textarea");
        showNotification("error", "Không thể điền PAC script vào form.");
      } else {
        showNotification("success", "Đã import ShadowRocket config và tạo PAC script!");
      }
    } else {
      showNotification("error", "Không tìm thấy textarea PAC Rules.");
    }
    
    // Reset file input
    e.target.value = "";
  } catch (error) {
    console.error("Failed to import ShadowRocket config:", error);
    showNotification("error", "Lỗi khi import config: " + error.message);
    e.target.value = "";
  }
});

// ===== AUTO VISIT FUNCTIONALITY =====

// Storage keys for auto visit
const AUTO_VISIT_STORAGE_KEY = 'autoVisitWebsites';
const AUTO_VISIT_SETTINGS_KEY = 'autoVisitSettings';
const AUTO_VISIT_ENABLED_KEY = 'autoVisitEnabled';

// Auto Visit state
let autoVisitWebsites = [];
let autoVisitSettings = {
  timeMode: 'fixed', // 'fixed' or 'random'
  fixedInterval: 30, // seconds
  randomMin: 10, // seconds
  randomMax: 60 // seconds
};
let autoVisitEnabled = false;

// Get saved websites
async function getAutoVisitWebsites() {
  const data = await chrome.storage.local.get([AUTO_VISIT_STORAGE_KEY]);
  return data[AUTO_VISIT_STORAGE_KEY] || [];
}

// Get auto visit settings
async function getAutoVisitSettings() {
  const data = await chrome.storage.local.get([AUTO_VISIT_SETTINGS_KEY]);
  return data[AUTO_VISIT_SETTINGS_KEY] || autoVisitSettings;
}

// Get auto visit enabled state
async function getAutoVisitEnabled() {
  const data = await chrome.storage.local.get([AUTO_VISIT_ENABLED_KEY]);
  return data[AUTO_VISIT_ENABLED_KEY] || false;
}

// Render website list
async function renderAutoVisitWebsiteList() {
  const websiteListEl = document.getElementById("autoVisitWebsiteList");
  if (!websiteListEl) return;
  
  autoVisitWebsites = await getAutoVisitWebsites();
  
  // Update website count in header
  const websiteListCard = websiteListEl.closest('.card');
  if (websiteListCard) {
    const cardHeader = websiteListCard.querySelector('.card-header .card-title');
    if (cardHeader) {
      const countText = autoVisitWebsites.length > 0 ? ` (${autoVisitWebsites.length})` : '';
      const titleText = cardHeader.textContent.replace(/\s*\(\d+\)\s*$/, '') + countText;
      // Keep the SVG icon
      const svgIcon = cardHeader.querySelector('svg');
      if (svgIcon) {
        cardHeader.innerHTML = '';
        cardHeader.appendChild(svgIcon.cloneNode(true));
        const titleSpan = document.createElement('span');
        titleSpan.textContent = 'Danh sách trang web' + countText;
        cardHeader.appendChild(titleSpan);
      }
    }
  }
  
  if (autoVisitWebsites.length === 0) {
    websiteListEl.innerHTML = `
      <div class="proxy-list-empty">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="currentColor" viewBox="0 0 16 16" class="empty-icon">
          <path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8m7.5-6.5a.5.5 0 0 1 .5.5v1.5H10a.5.5 0 0 1 0 1H8v1.5a.5.5 0 0 1-1 0V5H5.5a.5.5 0 0 1 0-1H7V2.5a.5.5 0 0 1 .5-.5M11.45 10.702c.34.586.787 1.12 1.316 1.566a7.47 7.47 0 0 1-1.316-1.566M9.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0m-6.5-2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h1a.5.5 0 0 0 0-1z"/>
        </svg>
        <p class="empty-text">Chưa có trang web nào được thêm</p>
      </div>
    `;
    return;
  }
  
  websiteListEl.innerHTML = autoVisitWebsites.map((website, index) => `
    <div class="proxy-item" data-index="${index}">
      <div class="proxy-item-info">
        <div class="proxy-item-title">
          <span class="proxy-item-type">WEB</span>
          <span>${website.name || website.url}</span>
        </div>
        <div class="proxy-item-details">
          ${website.url}
        </div>
      </div>
      <div class="proxy-item-actions">
        <button class="proxy-item-btn edit-website-btn" data-index="${index}" title="Chỉnh sửa">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16">
            <path d="M12.854.146a.5.5 0 0 0-.707 0L10.5 1.793 14.207 5.5l1.647-1.646a.5.5 0 0 0 0-.708zm.646 6.061L9.793 2.5 3.293 9H3.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.207zm-7.468 7.468A.5.5 0 0 1 6 13.5V13h-.5a.5.5 0 0 1-.5-.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.5-.5V10h-.5a.5.5 0 0 1-.175-.032l-.179.178a.5.5 0 0 0-.11.168l-2 5a.5.5 0 0 0 .65.65l5-2a.5.5 0 0 0 .168-.11z"/>
          </svg>
        </button>
        <button class="proxy-item-btn delete-website-btn" data-index="${index}" title="Xóa">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16">
            <path d="M2.5 1a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1H3v9a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4h.5a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zm3 4a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7A.5.5 0 0 1 5.5 5m5 0a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 .5-.5M4.5 5a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 .5-.5"/>
          </svg>
        </button>
      </div>
    </div>
  `).join("");
  
  // Add event listeners for edit and delete buttons
  websiteListEl.querySelectorAll(".edit-website-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      editAutoVisitWebsite(index);
    });
  });
  
  websiteListEl.querySelectorAll(".delete-website-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute("data-index"));
      deleteAutoVisitWebsite(index);
    });
  });
}

// Toggle website form
function toggleAutoVisitWebsiteForm(show, editingIndex = null) {
  const form = document.getElementById("autoVisitWebsiteForm");
  const list = document.getElementById("autoVisitWebsiteList");
  const addBtn = document.getElementById("addWebsiteBtn");
  const formTitle = document.getElementById("autoVisitFormTitle");
  const saveBtnText = document.getElementById("saveWebsiteBtnText");
  const editingInput = document.getElementById("editingWebsiteIndex");
  
  if (show) {
    form.style.display = "block";
    if (list) list.style.display = "none";
    if (addBtn) addBtn.style.display = "none";
    
    if (editingIndex !== null) {
      formTitle.textContent = "Chỉnh sửa trang web";
      saveBtnText.textContent = "Cập nhật trang web";
      editingInput.value = editingIndex;
      getAutoVisitWebsites().then(websites => {
        if (websites[editingIndex]) {
          document.getElementById("websiteUrl").value = websites[editingIndex].url || "";
          document.getElementById("websiteName").value = websites[editingIndex].name || "";
        }
      });
    } else {
      formTitle.textContent = "Thêm trang web mới";
      saveBtnText.textContent = "Lưu trang web";
      editingInput.value = "";
      document.getElementById("websiteUrl").value = "";
      document.getElementById("websiteName").value = "";
    }
  } else {
    form.style.display = "none";
    if (list) list.style.display = "block";
    if (addBtn) addBtn.style.display = "block";
  }
}

// Edit website
function editAutoVisitWebsite(index) {
  toggleAutoVisitWebsiteForm(true, index);
}

// Delete website
async function deleteAutoVisitWebsite(index) {
  if (!confirm("Bạn có chắc chắn muốn xóa trang web này?")) return;
  
  autoVisitWebsites = await getAutoVisitWebsites();
  autoVisitWebsites.splice(index, 1);
  await chrome.storage.local.set({ [AUTO_VISIT_STORAGE_KEY]: autoVisitWebsites });
  await renderAutoVisitWebsiteList();
  showNotification("success", "Đã xóa trang web.");
}

// Save website
document.getElementById("addWebsiteBtn")?.addEventListener("click", () => toggleAutoVisitWebsiteForm(true));
document.getElementById("closeAutoVisitFormBtn")?.addEventListener("click", () => toggleAutoVisitWebsiteForm(false));
document.getElementById("cancelWebsiteBtn")?.addEventListener("click", () => toggleAutoVisitWebsiteForm(false));

document.getElementById("saveWebsiteBtn")?.addEventListener("click", async () => {
  const url = document.getElementById("websiteUrl").value.trim();
  const name = document.getElementById("websiteName").value.trim();
  
  if (!url) {
    showNotification("error", "Vui lòng nhập URL trang web.");
    return;
  }
  
  // Validate URL
  try {
    new URL(url);
  } catch (e) {
    showNotification("error", "URL không hợp lệ. Vui lòng nhập URL đầy đủ (ví dụ: https://example.com)");
    return;
  }
  
  autoVisitWebsites = await getAutoVisitWebsites();
  const editingIndex = document.getElementById("editingWebsiteIndex").value;
  
  const website = { url, name: name || null };
  
  if (editingIndex !== "") {
    const index = parseInt(editingIndex);
    autoVisitWebsites[index] = website;
    await chrome.storage.local.set({ [AUTO_VISIT_STORAGE_KEY]: autoVisitWebsites });
    await renderAutoVisitWebsiteList();
    toggleAutoVisitWebsiteForm(false);
    showNotification("success", "Đã cập nhật trang web!");
  } else {
    // Check for duplicates
    if (autoVisitWebsites.some(w => w.url === url)) {
      showNotification("error", "Trang web này đã tồn tại trong danh sách.");
      return;
    }
    autoVisitWebsites.push(website);
    await chrome.storage.local.set({ [AUTO_VISIT_STORAGE_KEY]: autoVisitWebsites });
    await renderAutoVisitWebsiteList();
    toggleAutoVisitWebsiteForm(false);
    showNotification("success", "Đã thêm trang web!");
  }
});

// Time mode toggle
document.getElementById("autoVisitTimeMode")?.addEventListener("change", (e) => {
  const timeMode = e.target.value;
  const fixedGroup = document.getElementById("autoVisitFixedTimeGroup");
  const randomGroup = document.getElementById("autoVisitRandomTimeGroup");
  
  if (timeMode === "fixed") {
    if (fixedGroup) fixedGroup.style.display = "";
    if (randomGroup) randomGroup.style.display = "none";
  } else {
    if (fixedGroup) fixedGroup.style.display = "none";
    if (randomGroup) randomGroup.style.display = "";
  }
  
  // Save settings
  autoVisitSettings.timeMode = timeMode;
  chrome.storage.local.set({ [AUTO_VISIT_SETTINGS_KEY]: autoVisitSettings });
});

// Save time settings
document.getElementById("autoVisitFixedInterval")?.addEventListener("change", (e) => {
  autoVisitSettings.fixedInterval = parseInt(e.target.value) || 30;
  chrome.storage.local.set({ [AUTO_VISIT_SETTINGS_KEY]: autoVisitSettings });
});

document.getElementById("autoVisitRandomMin")?.addEventListener("change", (e) => {
  autoVisitSettings.randomMin = parseInt(e.target.value) || 10;
  chrome.storage.local.set({ [AUTO_VISIT_SETTINGS_KEY]: autoVisitSettings });
});

document.getElementById("autoVisitRandomMax")?.addEventListener("change", (e) => {
  autoVisitSettings.randomMax = parseInt(e.target.value) || 60;
  chrome.storage.local.set({ [AUTO_VISIT_SETTINGS_KEY]: autoVisitSettings });
});

// Auto Visit enabled toggle
document.getElementById("autoVisitEnabled")?.addEventListener("change", async (e) => {
  const enabled = e.target.checked;
  autoVisitEnabled = enabled;
  await chrome.storage.local.set({ [AUTO_VISIT_ENABLED_KEY]: enabled });
  
  const statusEl = document.getElementById("autoVisitStatus");
  const infoEl = document.getElementById("autoVisitInfo");
  
  if (statusEl) {
    statusEl.textContent = enabled ? "Đang chạy" : "Đang tắt";
    statusEl.style.color = enabled ? "var(--accent-success)" : "var(--text-secondary)";
  }
  
  if (infoEl) {
    infoEl.style.display = enabled && autoVisitWebsites.length > 0 ? "block" : "none";
  }
  
  // Send message to background script
  chrome.runtime.sendMessage({
    type: enabled ? "enableAutoVisit" : "disableAutoVisit",
    settings: autoVisitSettings,
    websites: autoVisitWebsites
  });
  
  showNotification(enabled ? "success" : "info", enabled ? "Đã bật Auto Visit" : "Đã tắt Auto Visit");
  
  // Start updating visit info if enabled
  if (enabled) {
    startAutoVisitInfoUpdate();
  } else {
    stopAutoVisitInfoUpdate();
  }
});

// Auto Visit Info Update
let autoVisitInfoInterval = null;

function startAutoVisitInfoUpdate() {
  stopAutoVisitInfoUpdate();
  
  // Update immediately
  updateAutoVisitInfo();
  
  // Update every second
  autoVisitInfoInterval = setInterval(() => {
    updateAutoVisitInfo();
  }, 1000);
}

function stopAutoVisitInfoUpdate() {
  if (autoVisitInfoInterval) {
    clearInterval(autoVisitInfoInterval);
    autoVisitInfoInterval = null;
  }
}

async function updateAutoVisitInfo() {
  if (!autoVisitEnabled || autoVisitWebsites.length === 0) {
    const infoEl = document.getElementById("autoVisitInfo");
    if (infoEl) infoEl.style.display = "none";
    return;
  }
  
  // Get current visit info from background
  try {
    const response = await chrome.runtime.sendMessage({ type: "getAutoVisitInfo" });
    if (response && response.ok) {
      const currentIndex = response.currentIndex || 0;
      const nextIndex = response.nextIndex || 0;
      const timeUntilNext = response.timeUntilNext || 0;
      
      const currentWebsite = autoVisitWebsites[currentIndex];
      const nextWebsite = autoVisitWebsites[nextIndex];
      
      const currentWebsiteEl = document.getElementById("autoVisitCurrentWebsite");
      const nextWebsiteEl = document.getElementById("autoVisitNextWebsite");
      const countdownEl = document.getElementById("autoVisitCountdown");
      
      if (currentWebsiteEl && currentWebsite) {
        currentWebsiteEl.textContent = currentWebsite.name || currentWebsite.url;
      }
      
      if (nextWebsiteEl && nextWebsite) {
        nextWebsiteEl.textContent = nextWebsite.name || nextWebsite.url;
      }
      
      if (countdownEl) {
        if (timeUntilNext > 0) {
          const minutes = Math.floor(timeUntilNext / 60);
          const seconds = timeUntilNext % 60;
          if (minutes > 0) {
            countdownEl.textContent = `(còn ${minutes}:${seconds.toString().padStart(2, '0')})`;
          } else {
            countdownEl.textContent = `(còn ${seconds}s)`;
          }
        } else {
          countdownEl.textContent = "";
        }
      }
    }
  } catch (e) {
    console.error("Failed to get auto visit info:", e);
  }
}

// Load auto visit state on init
(async () => {
  // Load websites
  await renderAutoVisitWebsiteList();
  
  // Load settings
  autoVisitSettings = await getAutoVisitSettings();
  document.getElementById("autoVisitTimeMode").value = autoVisitSettings.timeMode;
  document.getElementById("autoVisitFixedInterval").value = autoVisitSettings.fixedInterval;
  document.getElementById("autoVisitRandomMin").value = autoVisitSettings.randomMin;
  document.getElementById("autoVisitRandomMax").value = autoVisitSettings.randomMax;
  
  // Update time mode UI
  const timeModeSelect = document.getElementById("autoVisitTimeMode");
  if (timeModeSelect) {
    timeModeSelect.dispatchEvent(new Event('change'));
  }
  
  // Load enabled state
  autoVisitEnabled = await getAutoVisitEnabled();
  document.getElementById("autoVisitEnabled").checked = autoVisitEnabled;
  const statusEl = document.getElementById("autoVisitStatus");
  const infoEl = document.getElementById("autoVisitInfo");
  
  if (statusEl) {
    statusEl.textContent = autoVisitEnabled ? "Đang chạy" : "Đang tắt";
    statusEl.style.color = autoVisitEnabled ? "var(--accent-success)" : "var(--text-secondary)";
  }
  
  if (infoEl) {
    infoEl.style.display = autoVisitEnabled && autoVisitWebsites.length > 0 ? "block" : "none";
  }
  
  // Start updating visit info if enabled
  if (autoVisitEnabled && autoVisitWebsites.length > 0) {
    startAutoVisitInfoUpdate();
  }
})();

// ===== PRIVACY DASHBOARD FUNCTIONALITY =====

// Initialize Privacy Dashboard
async function initPrivacyDashboard() {
  if (!window.HAStealthProxy || !window.HAStealthProxy.PrivacyDashboard) {
    console.warn('[HA-StealthProxy] Privacy Dashboard module not loaded');
    return;
  }

  const dashboard = window.HAStealthProxy.PrivacyDashboard;
  
  // Get current protection status
  const st = await chrome.storage.local.get(['proxyEnabled', 'lastGeo', 'privacySettings', 'quickPrivacyMode']);
  
  // Use privacy settings if available, otherwise calculate from current state
  let protections;
  if (st.privacySettings && Object.keys(st.privacySettings).length > 0) {
    protections = st.privacySettings;
    // Ensure languageSpoofed is included
    if (protections.languageSpoofed === undefined) {
      protections.languageSpoofed = st.proxyEnabled && st.lastGeo && st.lastGeo.language ? true : false;
    }
  } else {
    protections = {
      proxyEnabled: st.proxyEnabled || false,
      fingerprintingProtection: true, // Always enabled when module is loaded
      geolocationSpoofed: st.proxyEnabled && st.lastGeo ? true : false,
      timezoneSpoofed: st.proxyEnabled && st.lastGeo && st.lastGeo.timezone ? true : false,
      languageSpoofed: st.proxyEnabled && st.lastGeo && st.lastGeo.language ? true : false,
      webrtcBlocked: true // Always enabled
    };
  }
  
  // If quick privacy mode is enabled, ensure all protections are on
  if (st.quickPrivacyMode) {
    protections = {
      proxyEnabled: true,
      fingerprintingProtection: true,
      geolocationSpoofed: true,
      timezoneSpoofed: true,
      languageSpoofed: true,
      webrtcBlocked: true,
      pluginDetectionBlocked: true,
      extensionDetectionBlocked: true,
      hardwareFingerprintingBlocked: true,
      screenFingerprintingBlocked: true,
      performanceFingerprintingBlocked: true,
      automationDetectionBlocked: true
    };
  }

  // Calculate and update privacy score
  const score = dashboard.calculatePrivacyScore(protections);
  const scoreElement = document.getElementById('privacyScoreValue');
  const textElement = document.getElementById('privacyScoreText');
  const progressElement = document.getElementById('privacyScoreProgress');
  
  dashboard.updatePrivacyScoreDisplay(score, scoreElement, textElement, progressElement);

  // Get and render fingerprint report
  try {
    const report = await dashboard.getFingerprintReport();
    const reportContainer = document.getElementById('fingerprintReport');
    dashboard.renderFingerprintReport(report, reportContainer);
  } catch(e) {
    console.error('[HA-StealthProxy] Failed to get fingerprint report:', e);
  }
}

// Privacy Preset handler
document.getElementById('privacyPreset')?.addEventListener('change', async (e) => {
  const presetName = e.target.value;
  // Update preset description
  const preset = window.HAStealthProxy?.PrivacyPresets?.presets[presetName];
  if (preset) {
    console.log(`[HA-StealthProxy] Privacy preset changed to: ${preset.name}`);
  }
});

document.getElementById('applyPrivacyPresetBtn')?.addEventListener('click', async () => {
  if (!window.HAStealthProxy || !window.HAStealthProxy.PrivacyPresets) {
    showNotification('error', 'Privacy Presets module chưa được load');
    return;
  }

  try {
    const presetName = document.getElementById('privacyPreset').value;
    const preset = await window.HAStealthProxy.PrivacyPresets.applyPreset(presetName);
    
    showNotification('success', `Đã áp dụng preset: ${preset.name} - ${preset.description}`);
    
    // Send message to background to apply settings if needed
    chrome.runtime.sendMessage({
      type: 'updatePrivacySettings',
      settings: preset.settings
    });
    
    await initPrivacyDashboard(); // Refresh dashboard
  } catch(e) {
    console.error('[HA-StealthProxy] Failed to apply preset:', e);
    showNotification('error', 'Không thể áp dụng preset: ' + e.message);
  }
});

// Quick Privacy Mode handler
document.getElementById('quickPrivacyMode')?.addEventListener('change', async (e) => {
  if (!window.HAStealthProxy || !window.HAStealthProxy.QuickPrivacyMode) {
    showNotification('error', 'Quick Privacy Mode module chưa được load');
    return;
  }

  const enabled = e.target.checked;
  
  try {
    if (enabled) {
      await window.HAStealthProxy.QuickPrivacyMode.enableAll();
      
      // Enable all protection toggles
      Object.keys(protectionToggles).forEach(toggleId => {
        const toggle = document.getElementById(toggleId);
        if (toggle) {
          toggle.checked = true;
          toggle.disabled = true; // Disable individual toggles when quick mode is on
        }
      });
      
      // Send message to background to apply settings
      chrome.runtime.sendMessage({
        type: 'updatePrivacySettings',
        settings: {
          proxyEnabled: true,
          fingerprintingProtection: true,
          geolocationSpoofed: true,
          timezoneSpoofed: true,
          languageSpoofed: true,
          webrtcBlocked: true,
          pluginDetectionBlocked: true,
          extensionDetectionBlocked: true,
          hardwareFingerprintingBlocked: true,
          screenFingerprintingBlocked: true,
          performanceFingerprintingBlocked: true,
          automationDetectionBlocked: true
        }
      });
      
      showNotification('success', 'Đã bật Quick Privacy Mode - Tất cả tính năng bảo vệ đã được kích hoạt');
    } else {
      await window.HAStealthProxy.QuickPrivacyMode.disable();
      
      // Re-enable individual toggles
      Object.keys(protectionToggles).forEach(toggleId => {
        const toggle = document.getElementById(toggleId);
        if (toggle) {
          toggle.disabled = false;
        }
      });
      
      showNotification('info', 'Đã tắt Quick Privacy Mode');
    }
    
    await loadProtectionToggles(); // Reload toggle states
    await initPrivacyDashboard(); // Refresh dashboard
  } catch(e) {
    console.error('[HA-StealthProxy] Failed to toggle Quick Privacy Mode:', e);
    showNotification('error', 'Không thể thay đổi Quick Privacy Mode');
  }
});

// Protection Toggles Handlers
const protectionToggles = {
  'protectionPluginDetection': 'pluginDetectionBlocked',
  'protectionExtensionDetection': 'extensionDetectionBlocked',
  'protectionHardwareFingerprinting': 'hardwareFingerprintingBlocked',
  'protectionScreenFingerprinting': 'screenFingerprintingBlocked',
  'protectionPerformanceFingerprinting': 'performanceFingerprintingBlocked',
  'protectionAutomationDetection': 'automationDetectionBlocked',
  'protectionWebRTC': 'webrtcBlocked',
  'protectionLanguageSpoof': 'languageSpoofed'
};

// Add event listeners for protection toggles
Object.keys(protectionToggles).forEach(toggleId => {
  const toggle = document.getElementById(toggleId);
  if (toggle) {
    toggle.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      const settingKey = protectionToggles[toggleId];
      
      // Get current privacy settings
      const st = await chrome.storage.local.get(['privacySettings']);
      const settings = st.privacySettings || {};
      settings[settingKey] = enabled;
      
      // Save updated settings
      await chrome.storage.local.set({ privacySettings: settings });
      
      // Send message to background to apply settings
      chrome.runtime.sendMessage({
        type: 'updatePrivacySettings',
        settings: settings
      });
      
      // Refresh dashboard
      await initPrivacyDashboard();
      
      showNotification(enabled ? 'success' : 'info', 
        enabled ? `Đã bật ${toggleId.replace('protection', '')}` : 
        `Đã tắt ${toggleId.replace('protection', '')}`);
    });
  }
});

// Load protection toggles state
async function loadProtectionToggles() {
  const st = await chrome.storage.local.get(['privacySettings', 'quickPrivacyMode']);
  const settings = st.privacySettings || {};
  
  // If quick privacy mode is enabled, all should be checked
  if (st.quickPrivacyMode) {
    Object.keys(protectionToggles).forEach(toggleId => {
      const toggle = document.getElementById(toggleId);
      if (toggle) {
        toggle.checked = true;
        toggle.disabled = true; // Disable when quick mode is on
      }
    });
  } else {
    // Load individual settings
    Object.keys(protectionToggles).forEach(toggleId => {
      const toggle = document.getElementById(toggleId);
      if (toggle) {
        const settingKey = protectionToggles[toggleId];
        toggle.checked = settings[settingKey] !== false; // Default to true if not set
        toggle.disabled = false;
      }
    });
  }
}

// Update protection toggles when quick privacy mode changes
document.getElementById('quickPrivacyMode')?.addEventListener('change', async (e) => {
  await loadProtectionToggles();
});

// Load quick privacy mode and preset state
(async () => {
  // Load quick privacy mode
  if (window.HAStealthProxy && window.HAStealthProxy.QuickPrivacyMode) {
    const enabled = await window.HAStealthProxy.QuickPrivacyMode.isEnabled();
    const checkbox = document.getElementById('quickPrivacyMode');
    if (checkbox) {
      checkbox.checked = enabled;
    }
  }
  
  // Load current preset
  if (window.HAStealthProxy && window.HAStealthProxy.PrivacyPresets) {
    const currentPreset = await window.HAStealthProxy.PrivacyPresets.getCurrentPreset();
    const presetSelect = document.getElementById('privacyPreset');
    if (presetSelect) {
      presetSelect.value = currentPreset;
    }
  }
  
  // Load protection toggles
  await loadProtectionToggles();
})();
