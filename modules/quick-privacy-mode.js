// ===== Quick Privacy Mode Module =====
// Module này xử lý Quick Privacy Mode - bật/tắt tất cả tính năng bảo vệ

(function() {
  'use strict';

  window.HAStealthProxy = window.HAStealthProxy || {};
  window.HAStealthProxy.QuickPrivacyMode = {
    
    /**
     * Enable all privacy protections
     * @returns {Promise<void>}
     */
    enableAll: async function() {
      const settings = {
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
        automationDetectionBlocked: true,
        userAgentRotation: true
      };

      await chrome.storage.local.set({
        quickPrivacyMode: true,
        privacySettings: settings
      });

      console.log('[HA-StealthProxy] Quick Privacy Mode enabled - All protections activated');
    },

    /**
     * Disable quick privacy mode (but keep current proxy settings)
     * @returns {Promise<void>}
     */
    disable: async function() {
      await chrome.storage.local.set({
        quickPrivacyMode: false
      });

      console.log('[HA-StealthProxy] Quick Privacy Mode disabled');
    },

    /**
     * Check if quick privacy mode is enabled
     * @returns {Promise<boolean>}
     */
    isEnabled: async function() {
      const data = await chrome.storage.local.get(['quickPrivacyMode']);
      return data.quickPrivacyMode || false;
    },

    /**
     * Get current privacy settings
     * @returns {Promise<Object>}
     */
    getSettings: async function() {
      const data = await chrome.storage.local.get(['privacySettings', 'quickPrivacyMode']);
      return {
        enabled: data.quickPrivacyMode || false,
        settings: data.privacySettings || {}
      };
    }
  };

})();

