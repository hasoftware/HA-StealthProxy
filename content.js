// ===== HA-StealthProxy Content Script - Anti-Detection =====
// Override các API để tránh Facebook và các trang web phát hiện fake location

(function() {
  'use strict';

  // Lấy geo data từ storage
  let fakeGeo = null;
  let fakeTimezone = null;
  let fakeLanguage = null;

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
          // Fallback: Map country code to language
          const countryToLang = {
            'US': 'en-US', 'GB': 'en-GB', 'CA': 'en-CA', 'AU': 'en-AU',
            'VN': 'vi-VN', 'TH': 'th-TH', 'ID': 'id-ID', 'MY': 'ms-MY',
            'SG': 'en-SG', 'PH': 'en-PH', 'JP': 'ja-JP', 'KR': 'ko-KR',
            'CN': 'zh-CN', 'TW': 'zh-TW', 'HK': 'zh-HK',
            'DE': 'de-DE', 'FR': 'fr-FR', 'ES': 'es-ES', 'IT': 'it-IT',
            'BR': 'pt-BR', 'PT': 'pt-PT', 'RU': 'ru-RU', 'IN': 'en-IN'
          };
          fakeLanguage = countryToLang[fakeGeo.countryCode] || 'en-US';
        }
        return true;
      }
    } catch(e) {
      console.error('Failed to get geo data:', e);
    }
    return false;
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
      const originalGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      const originalWatchPosition = navigator.geolocation.watchPosition.bind(navigator.geolocation);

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
      Object.defineProperty(navigator, 'geolocation', {
        get: function() {
          if (!fakeGeo) return navigator.geolocation;
          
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

    // Override Intl.DateTimeFormat
    const OriginalDateTimeFormat = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function(...args) {
      if (args.length === 0 || (args.length === 1 && typeof args[0] === 'string')) {
        args.push({ timeZone: fakeTimezone });
      } else if (args.length === 2 && typeof args[1] === 'object') {
        args[1] = { ...args[1], timeZone: fakeTimezone };
      }
      return new OriginalDateTimeFormat(...args);
    };

    // Override Date.prototype methods
    const originalGetTimezoneOffset = Date.prototype.getTimezoneOffset;
    Date.prototype.getTimezoneOffset = function() {
      if (fakeTimezone) {
        const match = fakeTimezone.match(/GMT([+-])(\d+)/);
        if (match) {
          const sign = match[1] === '+' ? -1 : 1;
          const hours = parseInt(match[2], 10);
          return sign * hours * 60;
        }
      }
      return originalGetTimezoneOffset.call(this);
    };

    // Override Date.toLocaleString
    const originalToLocaleString = Date.prototype.toLocaleString;
    Date.prototype.toLocaleString = function(...args) {
      if (fakeTimezone) {
        const options = args[1] || {};
        options.timeZone = fakeTimezone;
        args[1] = options;
      }
      return originalToLocaleString.apply(this, args);
    };
  }

  // Override language
  function overrideLanguage() {
    if (!fakeLanguage) return;

    Object.defineProperty(navigator, 'language', {
      get: () => fakeLanguage,
      configurable: true
    });

    Object.defineProperty(navigator, 'languages', {
      get: () => [fakeLanguage, fakeLanguage.split('-')[0]],
      configurable: true
    });
  }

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

  // Khởi tạo
  async function init() {
    const hasGeo = await getGeoData();
    if (hasGeo) {
      // Override geolocation first (most important for Google Maps)
      overrideGeolocation();
      overrideTimezone();
      overrideLanguage();
      blockWebRTCLeaks();
      overrideBatteryAPI();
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

    // Listen for geo updates
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && (changes.proxyEnabled || changes.lastGeo)) {
        getGeoData().then(hasGeo => {
          if (hasGeo) {
            overrideGeolocation();
            overrideTimezone();
            overrideLanguage();
            
            // Update global geo for injected scripts
            window._stealthGeo = fakeGeo;
          } else {
            delete window._stealthGeo;
          }
        });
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
