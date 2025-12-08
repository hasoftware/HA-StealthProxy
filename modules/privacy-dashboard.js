// ===== Privacy Dashboard Module =====
// Module này xử lý Privacy Dashboard logic và fingerprint detection

(function() {
  'use strict';

  window.HAStealthProxy = window.HAStealthProxy || {};
  window.HAStealthProxy.PrivacyDashboard = {
    
    /**
     * Calculate privacy score based on enabled protections
     * @param {Object} protections - Object with protection status
     * @returns {number} Privacy score (0-100)
     */
    calculatePrivacyScore: function(protections) {
      let score = 0;
      const maxScore = 100;
      const weights = {
        proxyEnabled: 30,
        fingerprintingProtection: 25,
        geolocationSpoofed: 15,
        timezoneSpoofed: 10,
        languageSpoofed: 10,
        webrtcBlocked: 10
      };

      if (protections.proxyEnabled) score += weights.proxyEnabled;
      if (protections.fingerprintingProtection) score += weights.fingerprintingProtection;
      if (protections.geolocationSpoofed) score += weights.geolocationSpoofed;
      if (protections.timezoneSpoofed) score += weights.timezoneSpoofed;
      if (protections.languageSpoofed) score += weights.languageSpoofed;
      if (protections.webrtcBlocked) score += weights.webrtcBlocked;

      return Math.min(score, maxScore);
    },

    /**
     * Get fingerprint report
     * @returns {Promise<Object>} Fingerprint report object
     */
    getFingerprintReport: async function() {
      const report = {
        userAgent: navigator.userAgent,
        language: navigator.language,
        languages: navigator.languages,
        platform: navigator.platform,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: navigator.deviceMemory || 'N/A',
        screenWidth: screen.width,
        screenHeight: screen.height,
        colorDepth: screen.colorDepth,
        pixelRatio: window.devicePixelRatio,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        plugins: navigator.plugins.length,
        webdriver: navigator.webdriver,
        chrome: typeof window.chrome !== 'undefined',
        leaks: []
      };

      // Check for leaks
      if (report.webdriver === true) {
        report.leaks.push('WebDriver detected');
      }
      if (report.chrome === true) {
        report.leaks.push('Chrome extension detected');
      }
      if (report.plugins > 0) {
        report.leaks.push('Plugins detected');
      }

      return report;
    },

    /**
     * Update privacy score display
     * @param {number} score - Privacy score (0-100)
     * @param {HTMLElement} scoreElement - Score display element
     * @param {HTMLElement} textElement - Text display element
     * @param {HTMLElement} progressElement - Progress circle element
     */
    updatePrivacyScoreDisplay: function(score, scoreElement, textElement, progressElement) {
      if (scoreElement) {
        scoreElement.textContent = score;
      }

      if (textElement) {
        let text = '';
        let color = '';
        if (score >= 80) {
          text = 'Bảo vệ xuất sắc';
          color = 'var(--accent-success)';
        } else if (score >= 60) {
          text = 'Bảo vệ tốt';
          color = 'var(--accent-success)';
        } else if (score >= 40) {
          text = 'Bảo vệ trung bình';
          color = 'var(--accent-warning)';
        } else {
          text = 'Cần cải thiện';
          color = 'var(--accent-danger)';
        }
        textElement.textContent = text;
        textElement.style.color = color;
      }

      if (progressElement) {
        const circumference = 2 * Math.PI * 50; // radius = 50
        const offset = circumference - (score / 100) * circumference;
        progressElement.style.strokeDashoffset = offset;
        progressElement.style.stroke = score >= 60 ? 'var(--accent-success)' : 
                                       score >= 40 ? 'var(--accent-warning)' : 
                                       'var(--accent-danger)';
      }
    },

    /**
     * Render fingerprint report
     * @param {Object} report - Fingerprint report object
     * @param {HTMLElement} container - Container element
     */
    renderFingerprintReport: function(report, container) {
      if (!container) return;

      const items = [
        { label: 'User-Agent', value: report.userAgent.substring(0, 50) + '...', status: 'info' },
        { label: 'Language', value: report.language, status: 'info' },
        { label: 'Platform', value: report.platform, status: 'info' },
        { label: 'Hardware Concurrency', value: report.hardwareConcurrency, status: 'info' },
        { label: 'Device Memory', value: report.deviceMemory, status: 'info' },
        { label: 'Screen Resolution', value: `${report.screenWidth}x${report.screenHeight}`, status: 'info' },
        { label: 'Color Depth', value: report.colorDepth, status: 'info' },
        { label: 'Pixel Ratio', value: report.pixelRatio, status: 'info' },
        { label: 'Timezone', value: report.timezone, status: 'info' },
        { label: 'Plugins', value: report.plugins, status: report.plugins > 0 ? 'warning' : 'success' },
        { label: 'WebDriver', value: report.webdriver ? 'Detected' : 'Not detected', status: report.webdriver ? 'danger' : 'success' },
        { label: 'Chrome Extension', value: report.chrome ? 'Detected' : 'Not detected', status: report.chrome ? 'danger' : 'success' }
      ];

      container.innerHTML = items.map(item => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background: var(--bg-primary); border-radius: 6px; margin-bottom: 8px;">
          <div style="flex: 1;">
            <div style="font-size: 12px; font-weight: 600; color: var(--text-primary); margin-bottom: 4px;">${item.label}</div>
            <div style="font-size: 11px; color: var(--text-secondary); word-break: break-all;">${item.value}</div>
          </div>
          <div style="margin-left: 12px;">
            ${item.status === 'success' ? '<span style="color: var(--accent-success);">✓</span>' : 
              item.status === 'warning' ? '<span style="color: var(--accent-warning);">⚠</span>' : 
              item.status === 'danger' ? '<span style="color: var(--accent-danger);">✗</span>' : 
              '<span style="color: var(--text-secondary);">ℹ</span>'}
          </div>
        </div>
      `).join('');

      // Add leak warnings if any
      if (report.leaks && report.leaks.length > 0) {
        const leakWarning = document.createElement('div');
        leakWarning.style.cssText = 'padding: 12px; background: var(--accent-danger); color: white; border-radius: 6px; margin-top: 12px; font-size: 12px;';
        leakWarning.innerHTML = `
          <strong>⚠️ Phát hiện rò rỉ:</strong><br>
          ${report.leaks.map(leak => `• ${leak}`).join('<br>')}
        `;
        container.appendChild(leakWarning);
      }
    }
  };

})();

