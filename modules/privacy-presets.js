// ===== Privacy Presets Module =====
// Module này xử lý Privacy Presets (Low/Medium/High)

(function() {
  'use strict';

  window.HAStealthProxy = window.HAStealthProxy || {};
  window.HAStealthProxy.PrivacyPresets = {
    
    /**
     * Privacy preset configurations
     */
    presets: {
      low: {
        name: 'Thấp',
        description: 'Chỉ bảo vệ cơ bản - Proxy và Geolocation',
        settings: {
          proxyEnabled: true,
          fingerprintingProtection: false,
          geolocationSpoofed: true,
          timezoneSpoofed: true,
          languageSpoofed: true,
          webrtcBlocked: true,
          pluginDetectionBlocked: false,
          extensionDetectionBlocked: false,
          hardwareFingerprintingBlocked: false,
          screenFingerprintingBlocked: false,
          performanceFingerprintingBlocked: false,
          automationDetectionBlocked: false
        }
      },
      medium: {
        name: 'Trung bình',
        description: 'Bảo vệ tốt - Khuyến nghị',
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
          screenFingerprintingBlocked: false,
          performanceFingerprintingBlocked: false,
          automationDetectionBlocked: true
        }
      },
      high: {
        name: 'Cao',
        description: 'Bảo vệ tối đa - Tất cả tính năng',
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
      }
    },

    /**
     * Apply privacy preset
     * @param {string} presetName - Preset name ('low', 'medium', 'high')
     * @returns {Promise<void>}
     */
    applyPreset: async function(presetName) {
      const preset = this.presets[presetName];
      if (!preset) {
        throw new Error(`Invalid preset: ${presetName}`);
      }

      // Save preset settings to storage
      await chrome.storage.local.set({
        privacyPreset: presetName,
        privacySettings: preset.settings
      });

      console.log(`[HA-StealthProxy] Applied privacy preset: ${presetName}`);
      return preset;
    },

    /**
     * Get current preset
     * @returns {Promise<string>} Current preset name
     */
    getCurrentPreset: async function() {
      const data = await chrome.storage.local.get(['privacyPreset']);
      return data.privacyPreset || 'medium';
    },

    /**
     * Get preset settings
     * @param {string} presetName - Preset name
     * @returns {Object} Preset settings
     */
    getPresetSettings: function(presetName) {
      const preset = this.presets[presetName];
      return preset ? preset.settings : null;
    }
  };

})();

