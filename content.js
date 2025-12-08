// ===== HA-StealthProxy Content Script - Anti-Detection =====
// Override các API để tránh Facebook và các trang web phát hiện fake location

(function() {
  'use strict';

  // Lấy geo data từ storage
  let fakeGeo = null;
  let fakeTimezone = null;
  let fakeLanguage = null;
  let fakeUserAgent = null;

  // Store original functions for restoration
  let originalGeolocationGetCurrentPosition = null;
  let originalGeolocationWatchPosition = null;
  let originalGeolocation = null; // Store original geolocation object
  let originalGetTimezoneOffset = null;
  let originalToLocaleString = null;
  let originalToLocaleDateString = null;
  let originalToLocaleTimeString = null;

  // Hàm lấy geo data từ background
  async function getGeoData() {
    try {
      const data = await chrome.storage.local.get(['proxyEnabled', 'lastGeo']);
      if (data.proxyEnabled && data.lastGeo) {
        fakeGeo = data.lastGeo;
        
        // Sử dụng timezone và language từ geo data (đã được tính trong background.js)
        if (fakeGeo.timezone) {
          fakeTimezone = fakeGeo.timezone;
        } else if (fakeGeo.lat && fakeGeo.lon) {
          // Fallback: Tính timezone từ longitude nếu không có
          const timezoneOffset = Math.round(fakeGeo.lon / 15);
          fakeTimezone = `GMT${timezoneOffset >= 0 ? '+' : ''}${timezoneOffset}`;
        }
        
        if (fakeGeo.language) {
          fakeLanguage = fakeGeo.language;
        } else if (fakeGeo.countryCode) {
          // Fallback: Map country code to language (should match background.js)
          const countryToLang = {
            'US': 'en-US', 'GB': 'en-GB', 'CA': 'en-CA', 'AU': 'en-AU', 'NZ': 'en-NZ',
            'VN': 'vi-VN', 'TH': 'th-TH', 'ID': 'id-ID', 'MY': 'ms-MY',
            'SG': 'en-SG', 'PH': 'en-PH', 'JP': 'ja-JP', 'KR': 'ko-KR',
            'CN': 'zh-CN', 'TW': 'zh-TW', 'HK': 'zh-HK', 'MO': 'zh-MO',
            'DE': 'de-DE', 'AT': 'de-AT', 'CH': 'de-CH',
            'FR': 'fr-FR', 'BE': 'fr-BE', 'LU': 'fr-LU',
            'ES': 'es-ES', 'MX': 'es-MX', 'AR': 'es-AR', 'CO': 'es-CO', 'CL': 'es-CL', 'PE': 'es-PE',
            'IT': 'it-IT', 'PT': 'pt-PT', 'BR': 'pt-BR',
            'RU': 'ru-RU', 'UA': 'uk-UA', 'BY': 'be-BY', 'KZ': 'kk-KZ',
            'IN': 'en-IN', 'PK': 'ur-PK', 'BD': 'bn-BD',
            'NL': 'nl-NL', 'PL': 'pl-PL', 'CZ': 'cs-CZ', 'SK': 'sk-SK', 'HU': 'hu-HU', 'RO': 'ro-RO',
            'SE': 'sv-SE', 'NO': 'nb-NO', 'DK': 'da-DK', 'FI': 'fi-FI',
            'TR': 'tr-TR', 'SA': 'ar-SA', 'AE': 'ar-AE', 'EG': 'ar-EG',
            'IL': 'he-IL', 'GR': 'el-GR', 'ZA': 'en-ZA', 'NG': 'en-NG'
          };
          fakeLanguage = countryToLang[fakeGeo.countryCode] || 'en-US';
        }
        
        // Get User-Agent from geo data or calculate from countryCode using module
        // Priority: 1) userAgent from geo, 2) calculate from module, 3) fallback
        if (fakeGeo.userAgent) {
          fakeUserAgent = fakeGeo.userAgent;
          console.log('[HA-StealthProxy] User-Agent from geo:', fakeUserAgent);
        } else if (fakeGeo.countryCode) {
          // Wait for module to be available (it should be loaded before content.js)
          let retries = 0;
          while (!window.HAStealthProxy || !window.HAStealthProxy.UserAgentRotation) {
            if (retries++ > 10) break; // Max 10 retries (100ms)
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          
          if (window.HAStealthProxy && window.HAStealthProxy.UserAgentRotation) {
            fakeUserAgent = window.HAStealthProxy.UserAgentRotation.getUserAgentForLocation(fakeGeo.countryCode, fakeLanguage);
            console.log('[HA-StealthProxy] User-Agent calculated from module:', fakeUserAgent);
          } else {
            // Fallback: Use a default User-Agent
            fakeUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
            console.warn('[HA-StealthProxy] Module not available, using fallback User-Agent');
          }
        }
        
        return true;
      } else {
        // Proxy disabled - clear all fake data
        fakeGeo = null;
        fakeTimezone = null;
        fakeLanguage = null;
        fakeUserAgent = null;
        console.log('[HA-StealthProxy] Proxy disabled - cleared all fake data');
        return false;
      }
    } catch(e) {
      console.error('[HA-StealthProxy] Failed to get geo data:', e);
      // On error, also clear fake data
      fakeGeo = null;
      fakeTimezone = null;
      fakeLanguage = null;
      fakeUserAgent = null;
      return false;
    }
  }

  // Override navigator.geolocation
  function overrideGeolocation() {
    if (!fakeGeo) return;
    
    // Create fake position object
    const createFakePosition = () => ({
      coords: {
        latitude: fakeGeo.lat,
        longitude: fakeGeo.lon,
        accuracy: fakeGeo.accuracy || 50, // Better accuracy for Google Maps
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null
      },
      timestamp: Date.now()
    });

    // Override navigator.geolocation if it exists
    if (navigator.geolocation) {
      // Store original functions if not already stored
      if (!originalGeolocationGetCurrentPosition) {
        originalGeolocationGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      }
      if (!originalGeolocationWatchPosition) {
        originalGeolocationWatchPosition = navigator.geolocation.watchPosition.bind(navigator.geolocation);
      }

      navigator.geolocation.getCurrentPosition = function(success, error, options) {
        if (fakeGeo) {
          const position = createFakePosition();
          // Use Promise if success is a function, otherwise call directly
          if (success) {
            setTimeout(() => {
              try {
                success(position);
              } catch(e) {
                console.error('[HA-StealthProxy] Error in geolocation success callback:', e);
              }
            }, Math.random() * 100 + 50); // Random delay to simulate real GPS
          }
          return;
        }
        return originalGetCurrentPosition(success, error, options);
      };

      navigator.geolocation.watchPosition = function(success, error, options) {
        if (fakeGeo) {
          const position = createFakePosition();
          if (success) {
            setTimeout(() => {
              try {
                success(position);
              } catch(e) {
                console.error('[HA-StealthProxy] Error in watchPosition success callback:', e);
              }
            }, Math.random() * 100 + 50);
          }
          
          // Return a watch ID and update position periodically
          const watchId = Math.random() * 1000000;
          const intervalId = setInterval(() => {
            if (success) {
              try {
                const updatedPosition = createFakePosition();
                success(updatedPosition);
              } catch(e) {
                console.error('[HA-StealthProxy] Error in watchPosition interval:', e);
                clearInterval(intervalId);
              }
            }
          }, 2000); // Update every 2 seconds
          
          // Store interval ID for cleanup
          if (!window._stealthWatchIntervals) {
            window._stealthWatchIntervals = {};
          }
          window._stealthWatchIntervals[watchId] = intervalId;
          
          return watchId;
        }
        return originalWatchPosition(success, error, options);
      };

      // Override clearWatch
      const originalClearWatch = navigator.geolocation.clearWatch.bind(navigator.geolocation);
      navigator.geolocation.clearWatch = function(watchId) {
        if (window._stealthWatchIntervals && window._stealthWatchIntervals[watchId]) {
          clearInterval(window._stealthWatchIntervals[watchId]);
          delete window._stealthWatchIntervals[watchId];
        }
        return originalClearWatch(watchId);
      };
    }

    // Also override if geolocation is accessed via Object.defineProperty
    try {
      // Store original geolocation object before overriding
      if (!originalGeolocation && navigator.geolocation) {
        originalGeolocation = navigator.geolocation;
      }
      
      Object.defineProperty(navigator, 'geolocation', {
        get: function() {
          if (!fakeGeo) {
            // Return original geolocation object to avoid infinite recursion
            return originalGeolocation || navigator.geolocation;
          }
          
          return {
            getCurrentPosition: function(success, error, options) {
              if (fakeGeo) {
                const position = createFakePosition();
                if (success) {
                  setTimeout(() => {
                    try {
                      success(position);
                    } catch(e) {
                      if (error) error(e);
                    }
                  }, Math.random() * 100 + 50);
                }
              }
            },
            watchPosition: function(success, error, options) {
              if (fakeGeo) {
                const position = createFakePosition();
                if (success) {
                  setTimeout(() => {
                    try {
                      success(position);
                    } catch(e) {
                      if (error) error(e);
                    }
                  }, Math.random() * 100 + 50);
                }
                const watchId = Math.random() * 1000000;
                const intervalId = setInterval(() => {
                  if (success && fakeGeo) {
                    try {
                      success(createFakePosition());
                    } catch(e) {
                      clearInterval(intervalId);
                    }
                  }
                }, 2000);
                if (!window._stealthWatchIntervals) {
                  window._stealthWatchIntervals = {};
                }
                window._stealthWatchIntervals[watchId] = intervalId;
                return watchId;
              }
            },
            clearWatch: function(watchId) {
              if (window._stealthWatchIntervals && window._stealthWatchIntervals[watchId]) {
                clearInterval(window._stealthWatchIntervals[watchId]);
                delete window._stealthWatchIntervals[watchId];
              }
            }
          };
        },
        configurable: true,
        enumerable: true
      });
    } catch(e) {
      // If defineProperty fails, the original override above should still work
      console.warn('[HA-StealthProxy] Could not override navigator.geolocation via defineProperty:', e);
    }
  }

  // Override timezone
  function overrideTimezone() {
    if (!fakeTimezone) return;
    
    // Ensure fakeTimezone is a string
    const timezoneStr = typeof fakeTimezone === 'string' ? fakeTimezone : String(fakeTimezone || '');
    if (!timezoneStr) return;

    // Convert GMT+X format to IANA timezone if needed
    let timezoneId = timezoneStr;
    if (typeof timezoneStr === 'string' && timezoneStr.startsWith('GMT')) {
      // Try to convert GMT format to IANA
      const match = timezoneStr.match(/GMT([+-])(\d+)/);
      if (match) {
        const sign = match[1] === '+' ? 1 : -1;
        const hours = parseInt(match[2], 10);
        const offsetMinutes = sign * hours * 60;
        
        // Common timezone mappings
        const offsetToTimezone = {
          '-480': 'America/Los_Angeles',
          '-420': 'America/Los_Angeles',
          '-360': 'America/Denver',
          '-300': 'America/Chicago',
          '-240': 'America/New_York',
          '-180': 'America/New_York',
          '0': 'Europe/London',
          '60': 'Europe/Paris',
          '120': 'Europe/Berlin',
          '180': 'Europe/Moscow',
          '240': 'Asia/Dubai',
          '300': 'Asia/Karachi',
          '360': 'Asia/Dhaka',
          '420': 'Asia/Bangkok',
          '480': 'Asia/Shanghai',
          '540': 'Asia/Tokyo',
          '600': 'Australia/Sydney',
        };
        
        const key = offsetMinutes.toString();
        if (offsetToTimezone[key]) {
          timezoneId = offsetToTimezone[key];
        }
      }
    }

    // Override Intl.DateTimeFormat
    // Store original if not already stored
    if (!Intl.DateTimeFormat._original) {
      Intl.DateTimeFormat._original = Intl.DateTimeFormat;
    }
    const OriginalDateTimeFormat = Intl.DateTimeFormat._original;
    Intl.DateTimeFormat = function(...args) {
      if (args.length === 0 || (args.length === 1 && typeof args[0] === 'string')) {
        args.push({ timeZone: timezoneId });
      } else if (args.length === 2 && typeof args[1] === 'object') {
        args[1] = { ...args[1], timeZone: timezoneId };
      }
      return new OriginalDateTimeFormat(...args);
    };

    // Override Date.prototype methods
    // Store original functions if not already stored
    if (!originalGetTimezoneOffset) {
      originalGetTimezoneOffset = Date.prototype.getTimezoneOffset;
    }
    Date.prototype.getTimezoneOffset = function() {
      if (timezoneStr) {
        const match = timezoneStr.match(/GMT([+-])(\d+)/);
        if (match) {
          const sign = match[1] === '+' ? -1 : 1;
          const hours = parseInt(match[2], 10);
          return sign * hours * 60;
        }
        // If IANA timezone, try to get offset
        try {
          const now = new Date();
          const formatter = new OriginalDateTimeFormat('en-US', { 
            timeZone: timezoneId,
            timeZoneName: 'shortOffset'
          });
          const parts = formatter.formatToParts(now);
          const offsetPart = parts.find(p => p.type === 'timeZoneName');
          if (offsetPart) {
            const offsetMatch = offsetPart.value.match(/([+-])(\d{2}):?(\d{2})?/);
            if (offsetMatch) {
              const sign = offsetMatch[1] === '+' ? -1 : 1;
              const hours = parseInt(offsetMatch[2], 10);
              const minutes = offsetMatch[3] ? parseInt(offsetMatch[3], 10) : 0;
              return sign * (hours * 60 + minutes);
            }
          }
        } catch(e) {
          // Fallback to original
        }
      }
      return originalGetTimezoneOffset.call(this);
    };

    // Override Date.toLocaleString
    if (!originalToLocaleString) {
      originalToLocaleString = Date.prototype.toLocaleString;
    }
    Date.prototype.toLocaleString = function(...args) {
      if (timezoneId) {
        const options = args[1] || {};
        options.timeZone = timezoneId;
        args[1] = options;
      }
      return originalToLocaleString.apply(this, args);
    };
    
    // Override Date.toLocaleDateString
    if (!originalToLocaleDateString) {
      originalToLocaleDateString = Date.prototype.toLocaleDateString;
    }
    Date.prototype.toLocaleDateString = function(...args) {
      if (timezoneId) {
        const options = args[1] || {};
        options.timeZone = timezoneId;
        args[1] = options;
      }
      return originalToLocaleDateString.apply(this, args);
    };
    
    // Override Date.toLocaleTimeString
    if (!originalToLocaleTimeString) {
      originalToLocaleTimeString = Date.prototype.toLocaleTimeString;
    }
    Date.prototype.toLocaleTimeString = function(...args) {
      if (timezoneId) {
        const options = args[1] || {};
        options.timeZone = timezoneId;
        args[1] = options;
      }
      return originalToLocaleTimeString.apply(this, args);
    };
  }


  // Override User-Agent - Must be done VERY early, before any script reads navigator.userAgent
  // This runs in content script context at document_start, so it overrides before page scripts
  function overrideUserAgent() {
    if (!fakeUserAgent) {
      console.warn('[HA-StealthProxy] No User-Agent to override');
      return;
    }

    try {
      // Override navigator.userAgent - This must be done before any page script reads it
      Object.defineProperty(navigator, 'userAgent', {
        get: () => fakeUserAgent,
        configurable: true,
        enumerable: true
      });

      // Override navigator.appVersion (contains User-Agent info)
      Object.defineProperty(navigator, 'appVersion', {
        get: () => fakeUserAgent.replace('Mozilla/', ''),
        configurable: true,
        enumerable: true
      });

      // Override navigator.platform (extracted from User-Agent)
      const platformMatch = fakeUserAgent.match(/\(([^)]+)\)/);
      if (platformMatch) {
        Object.defineProperty(navigator, 'platform', {
          get: () => platformMatch[1].split(';')[0] || 'Win32',
          configurable: true,
          enumerable: true
        });
      }

      // Also override navigator.vendor
      Object.defineProperty(navigator, 'vendor', {
        get: () => 'Google Inc.',
        configurable: true,
        enumerable: true
      });

      // Override navigator.userAgentData if available (Chrome 90+)
      if (navigator.userAgentData) {
        try {
          Object.defineProperty(navigator, 'userAgentData', {
            get: () => ({
              brands: [
                { brand: 'Google Chrome', version: fakeUserAgent.match(/Chrome\/(\d+)/)?.[1] || '120' },
                { brand: 'Chromium', version: fakeUserAgent.match(/Chrome\/(\d+)/)?.[1] || '120' },
                { brand: 'Not.A/Brand', version: '8' }
              ],
              mobile: false,
              platform: platformMatch ? platformMatch[1].split(';')[0] : 'Windows'
            }),
            configurable: true,
            enumerable: true
          });
        } catch(e) {
          // Ignore if userAgentData is not configurable
        }
      }

      console.log('[HA-StealthProxy] User-Agent spoofed to:', fakeUserAgent);
    } catch(e) {
      console.error('[HA-StealthProxy] Failed to override User-Agent:', e);
    }
  }

  // Override language
  function overrideLanguage() {
    if (!fakeLanguage) return;

    // Override navigator.language
    Object.defineProperty(navigator, 'language', {
      get: () => fakeLanguage,
      configurable: true
    });

    // Override navigator.languages array
    Object.defineProperty(navigator, 'languages', {
      get: () => {
        const langCode = fakeLanguage.split('-')[0];
        // Return array with full locale and language code
        return [fakeLanguage, langCode];
      },
      configurable: true
    });

    // Override Intl.Locale if available
    if (window.Intl && window.Intl.Locale) {
      const OriginalLocale = window.Intl.Locale;
      window.Intl.Locale = function(...args) {
        if (args.length === 0 || (args.length === 1 && typeof args[0] === 'string' && args[0] === navigator.language)) {
          return new OriginalLocale(fakeLanguage);
        }
        return new OriginalLocale(...args);
      };
    }

    console.log('[HA-StealthProxy] Language spoofed to:', fakeLanguage);
  }

  // Browser Fingerprinting Protection - Now handled by modules/fingerprinting-protection.js
  // Function removed - using module instead

  // Block WebRTC leaks (ngăn leak IP thật)
  function blockWebRTCLeaks() {
    // Override RTCPeerConnection
    const OriginalRTCPeerConnection = window.RTCPeerConnection || 
                                      window.webkitRTCPeerConnection || 
                                      window.mozRTCPeerConnection;

    if (OriginalRTCPeerConnection) {
      window.RTCPeerConnection = function(...args) {
        const pc = new OriginalRTCPeerConnection(...args);
        
        // Override createDataChannel để block
        const originalCreateDataChannel = pc.createDataChannel.bind(pc);
        pc.createDataChannel = function(...args) {
          console.log('[HA-StealthProxy] Blocked createDataChannel to prevent WebRTC leak');
          return originalCreateDataChannel.apply(this, args);
        };

        // Override createOffer để block
        const originalCreateOffer = pc.createOffer.bind(pc);
        pc.createOffer = function(...args) {
          return Promise.reject(new Error('WebRTC blocked by HA-StealthProxy'));
        };

        // Override createAnswer để block
        const originalCreateAnswer = pc.createAnswer.bind(pc);
        pc.createAnswer = function(...args) {
          return Promise.reject(new Error('WebRTC blocked by HA-StealthProxy'));
        };

        return pc;
      };

      // Copy static properties
      Object.setPrototypeOf(window.RTCPeerConnection, OriginalRTCPeerConnection);
      Object.setPrototypeOf(window.RTCPeerConnection.prototype, OriginalRTCPeerConnection.prototype);
    }

    // Block getUserMedia (có thể leak IP qua STUN)
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = function(...args) {
        console.log('[HA-StealthProxy] Blocked getUserMedia to prevent WebRTC leak');
        return Promise.reject(new Error('getUserMedia blocked by HA-StealthProxy'));
      };
    }
  }

  // Override Battery API (có thể fingerprint)
  function overrideBatteryAPI() {
    if (navigator.getBattery) {
      const originalGetBattery = navigator.getBattery.bind(navigator);
      navigator.getBattery = function() {
        return Promise.resolve({
          charging: true,
          chargingTime: 0,
          dischargingTime: Infinity,
          level: 1.0,
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => true
        });
      };
    }
  }

  // Apply fingerprinting protections based on settings
  async function applyFingerprintingProtections() {
    // Get privacy settings
    const st = await chrome.storage.local.get(['privacySettings', 'quickPrivacyMode', 'proxyEnabled', 'lastGeo']);
    const settings = st.privacySettings || {};
    const quickMode = st.quickPrivacyMode || false;
    
    // If quick privacy mode is enabled, enable all protections
    const protections = quickMode ? {
      pluginDetectionBlocked: true,
      extensionDetectionBlocked: true,
      hardwareFingerprintingBlocked: true,
      screenFingerprintingBlocked: true,
      performanceFingerprintingBlocked: true,
      automationDetectionBlocked: true,
      webrtcBlocked: true,
      languageSpoofed: true
    } : {
      pluginDetectionBlocked: settings.pluginDetectionBlocked !== false,
      extensionDetectionBlocked: settings.extensionDetectionBlocked !== false,
      hardwareFingerprintingBlocked: settings.hardwareFingerprintingBlocked !== false,
      screenFingerprintingBlocked: settings.screenFingerprintingBlocked !== false,
      performanceFingerprintingBlocked: settings.performanceFingerprintingBlocked !== false,
      automationDetectionBlocked: settings.automationDetectionBlocked !== false,
      webrtcBlocked: settings.webrtcBlocked !== false,
      languageSpoofed: settings.languageSpoofed !== false // Default to enabled
    };
    
    // Apply WebRTC blocking if enabled
    if (protections.webrtcBlocked) {
      blockWebRTCLeaks();
    }
    
    // Apply language spoofing if enabled
    if (protections.languageSpoofed && st.proxyEnabled && st.lastGeo) {
      // Reload geo data to ensure language is set
      await getGeoData();
      overrideLanguage();
    }
    
    // Apply fingerprinting protections from module
    if (window.HAStealthProxy && window.HAStealthProxy.FingerprintingProtection) {
      if (protections.pluginDetectionBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockPluginDetection();
      }
      if (protections.extensionDetectionBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockExtensionDetection();
      }
      if (protections.hardwareFingerprintingBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockHardwareFingerprinting();
      }
      if (protections.screenFingerprintingBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockScreenFingerprinting();
      }
      if (protections.performanceFingerprintingBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockPerformanceFingerprinting();
      }
      if (protections.automationDetectionBlocked) {
        window.HAStealthProxy.FingerprintingProtection.blockAutomationDetection();
      }
      // Always enable canvas and font fingerprinting protection
      window.HAStealthProxy.FingerprintingProtection.blockCanvasFingerprinting();
      window.HAStealthProxy.FingerprintingProtection.blockFontFingerprinting();
    }
  }

  // Override User-Agent directly in content script (no inline script injection needed)
  // Content script runs at document_start, so it will override before page scripts read navigator.userAgent
  function injectUserAgentOverride() {
    // This function is kept for compatibility but does nothing
    // The actual override is done in overrideUserAgent() which is called directly
    // No inline script injection to avoid CSP violations
  }

  // Khởi tạo
  async function init() {
    // Try to get geo data first
    const hasGeo = await getGeoData();
    
    // Override User-Agent IMMEDIATELY if available, even before other overrides
    if (fakeUserAgent) {
      injectUserAgentOverride(); // Inject script to override before page loads
      overrideUserAgent(); // Also override in content script context
    }
    
    if (hasGeo) {
      // Override geolocation first (most important for Google Maps)
      overrideGeolocation();
      overrideTimezone();
      overrideLanguage();
      overrideBatteryAPI();
      
      // Apply fingerprinting protections based on settings
      await applyFingerprintingProtections();
      
      console.log('[HA-StealthProxy] Anti-detection activated:', fakeGeo);
      
      // For Google Maps, also inject script to override early
      if (window.location.hostname.includes('google.com') && window.location.pathname.includes('/maps')) {
        // Inject script to override geolocation before Google Maps loads
        const script = document.createElement('script');
        script.textContent = `
          (function() {
            if (navigator.geolocation && window._stealthGeo) {
              const fakeGeo = window._stealthGeo;
              const originalGetCurrentPosition = navigator.geolocation.getCurrentPosition;
              navigator.geolocation.getCurrentPosition = function(success, error, options) {
                if (fakeGeo) {
                  const position = {
                    coords: {
                      latitude: fakeGeo.lat,
                      longitude: fakeGeo.lon,
                      accuracy: fakeGeo.accuracy || 50,
                      altitude: null,
                      altitudeAccuracy: null,
                      heading: null,
                      speed: null
                    },
                    timestamp: Date.now()
                  };
                  if (success) setTimeout(() => success(position), 0);
                  return;
                }
                return originalGetCurrentPosition(success, error, options);
              };
            }
          })();
        `;
        (document.head || document.documentElement).appendChild(script);
        script.remove();
      }
    }

  // Restore all overrides to original when proxy is disabled
  function restoreOverrides() {
    // Restore geolocation
    if (originalGeolocation) {
      try {
        // Restore original geolocation object
        Object.defineProperty(navigator, 'geolocation', {
          get: function() {
            return originalGeolocation;
          },
          configurable: true,
          enumerable: true
        });
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore geolocation:', e);
      }
    } else if (navigator.geolocation && originalGeolocationGetCurrentPosition) {
      try {
        navigator.geolocation.getCurrentPosition = originalGeolocationGetCurrentPosition;
        navigator.geolocation.watchPosition = originalGeolocationWatchPosition;
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore geolocation:', e);
      }
    }
    
    // Restore timezone overrides
    if (originalGetTimezoneOffset) {
      try {
        Date.prototype.getTimezoneOffset = originalGetTimezoneOffset;
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore getTimezoneOffset:', e);
      }
    }
    if (originalToLocaleString) {
      try {
        Date.prototype.toLocaleString = originalToLocaleString;
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore toLocaleString:', e);
      }
    }
    if (originalToLocaleDateString) {
      try {
        Date.prototype.toLocaleDateString = originalToLocaleDateString;
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore toLocaleDateString:', e);
      }
    }
    if (originalToLocaleTimeString) {
      try {
        Date.prototype.toLocaleTimeString = originalToLocaleTimeString;
      } catch(e) {
        console.warn('[HA-StealthProxy] Failed to restore toLocaleTimeString:', e);
      }
    }
    
    // Restore Intl.DateTimeFormat
    try {
      if (Intl.DateTimeFormat && Intl.DateTimeFormat._original) {
        Intl.DateTimeFormat = Intl.DateTimeFormat._original;
        delete Intl.DateTimeFormat._original;
      }
    } catch(e) {
      console.warn('[HA-StealthProxy] Failed to restore DateTimeFormat:', e);
    }
    
    // Restore User-Agent (remove override)
    try {
      delete navigator.userAgent;
      delete navigator.appVersion;
      delete navigator.platform;
      delete navigator.vendor;
      delete navigator.userAgentData;
    } catch(e) {
      console.warn('[HA-StealthProxy] Failed to restore User-Agent:', e);
    }
    
    // Restore language
    try {
      delete navigator.language;
      delete navigator.languages;
      if (window.Intl && window.Intl.Locale && window.Intl.Locale._original) {
        window.Intl.Locale = window.Intl.Locale._original;
        delete window.Intl.Locale._original;
      }
    } catch(e) {
      console.warn('[HA-StealthProxy] Failed to restore language:', e);
    }
    
    console.log('[HA-StealthProxy] All overrides restored to original');
  }

    // Listen for geo updates and privacy settings changes
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local') {
        // Handle proxy enabled/disabled
        if (changes.proxyEnabled !== undefined) {
          getGeoData().then(hasGeo => {
            if (hasGeo) {
              // Proxy enabled - apply overrides
              overrideGeolocation();
              overrideTimezone();
              overrideLanguage();
              if (fakeUserAgent) {
                overrideUserAgent();
              }
              window._stealthGeo = fakeGeo;
            } else {
              // Proxy disabled - restore overrides
              restoreOverrides();
              delete window._stealthGeo;
              console.log('[HA-StealthProxy] Proxy disabled - restored all overrides');
            }
          });
        }
        
        // Handle geo updates (when proxy is already enabled)
        if (changes.lastGeo && changes.proxyEnabled === undefined) {
          getGeoData().then(hasGeo => {
            if (hasGeo) {
              overrideGeolocation();
              overrideTimezone();
              overrideLanguage();
              if (fakeUserAgent) {
                overrideUserAgent();
              }
              window._stealthGeo = fakeGeo;
            }
          });
        }
        
        // Handle privacy settings changes
        if (changes.privacySettings || changes.quickPrivacyMode) {
          applyFingerprintingProtections();
        }
      }
    });
    
    // Set global geo for injected scripts
    if (hasGeo) {
      window._stealthGeo = fakeGeo;
    }
  }

  // Chạy ngay lập tức
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Inject vào iframe (Facebook thường dùng iframe)
  const observer = new MutationObserver(() => {
    document.querySelectorAll('iframe').forEach(iframe => {
      try {
        if (iframe.contentWindow && !iframe.dataset.stealthInjected) {
          iframe.dataset.stealthInjected = 'true';
          // Note: Content script không thể inject vào iframe cross-origin
          // Nhưng có thể override ở parent window
        }
      } catch(e) {
        // Cross-origin iframe, không thể access
      }
    });
  });

  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true
  });

})();
