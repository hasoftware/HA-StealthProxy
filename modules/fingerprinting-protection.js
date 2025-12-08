// ===== Browser Fingerprinting Protection Module =====
// Module này chứa tất cả các hàm chống browser fingerprinting

(function() {
  'use strict';

  // Export functions to window object for use in content script
  window.HAStealthProxy = window.HAStealthProxy || {};
  window.HAStealthProxy.FingerprintingProtection = {
    
    /**
     * Block plugin detection
     */
    blockPluginDetection: function() {
      Object.defineProperty(navigator, 'plugins', {
        get: () => {
          const fakePlugins = [];
          fakePlugins.item = () => null;
          fakePlugins.namedItem = () => null;
          fakePlugins.refresh = () => {};
          return fakePlugins;
        },
        configurable: true
      });

      Object.defineProperty(navigator, 'mimeTypes', {
        get: () => {
          const fakeMimeTypes = [];
          fakeMimeTypes.item = () => null;
          fakeMimeTypes.namedItem = () => null;
          return fakeMimeTypes;
        },
        configurable: true
      });
    },

    /**
     * Block extension detection
     */
    blockExtensionDetection: function() {
      // Block detection via chrome object
      if (typeof window.chrome !== 'undefined') {
        try {
          Object.defineProperty(window.chrome, 'runtime', {
            get: () => undefined,
            configurable: true
          });
        } catch(e) {}
      }

      // Block detection via __webdriver
      Object.defineProperty(navigator, 'webdriver', {
        get: () => false,
        configurable: true
      });

      // Block detection via window.chrome
      try {
        Object.defineProperty(window, 'chrome', {
          get: () => undefined,
          configurable: true,
          enumerable: false
        });
      } catch(e) {}

      // Block detection via document.documentElement
      const originalGetAttribute = Element.prototype.getAttribute;
      Element.prototype.getAttribute = function(name) {
        if (name === 'webdriver' || name === 'driver') {
          return null;
        }
        return originalGetAttribute.call(this, name);
      };
    },

    /**
     * Block hardware fingerprinting
     */
    blockHardwareFingerprinting: function() {
      // Override hardwareConcurrency
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => 4, // Common value
        configurable: true
      });

      // Override deviceMemory
      if (navigator.deviceMemory !== undefined) {
        Object.defineProperty(navigator, 'deviceMemory', {
          get: () => 8, // Common value
          configurable: true
        });
      }

      // Override platform
      Object.defineProperty(navigator, 'platform', {
        get: () => {
          const ua = navigator.userAgent;
          if (ua.includes('Win')) return 'Win32';
          if (ua.includes('Mac')) return 'MacIntel';
          if (ua.includes('Linux')) return 'Linux x86_64';
          return 'Win32'; // Default
        },
        configurable: true
      });
    },

    /**
     * Block screen fingerprinting
     */
    blockScreenFingerprinting: function() {
      const originalScreen = window.screen;
      Object.defineProperty(window, 'screen', {
        get: () => {
          const screen = Object.create(originalScreen);
          Object.defineProperty(screen, 'width', {
            get: () => originalScreen.width,
            configurable: true
          });
          Object.defineProperty(screen, 'height', {
            get: () => originalScreen.height,
            configurable: true
          });
          Object.defineProperty(screen, 'availWidth', {
            get: () => originalScreen.availWidth,
            configurable: true
          });
          Object.defineProperty(screen, 'availHeight', {
            get: () => originalScreen.availHeight,
            configurable: true
          });
          return screen;
        },
        configurable: true
      });
    },

    /**
     * Block performance API fingerprinting
     */
    blockPerformanceFingerprinting: function() {
      if (window.performance && window.performance.memory) {
        Object.defineProperty(window.performance, 'memory', {
          get: () => ({
            jsHeapSizeLimit: 2147483648,
            totalJSHeapSize: 10000000,
            usedJSHeapSize: 5000000
          }),
          configurable: true
        });
      }
    },

    /**
     * Block automation detection
     */
    blockAutomationDetection: function() {
      // Block detection via window.navigator.webdriver
      Object.defineProperty(navigator, 'webdriver', {
        get: () => false,
        configurable: true
      });

      // Block detection via document.$cdc_ or document.$chrome_selenium
      const originalQuerySelector = Document.prototype.querySelector;
      Document.prototype.querySelector = function(selector) {
        if (selector && (selector.includes('$cdc_') || selector.includes('$chrome_selenium'))) {
          return null;
        }
        return originalQuerySelector.call(this, selector);
      };

      // Block detection via window.document.$cdc_ or window.document.$chrome_selenium
      const originalGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
      Object.getOwnPropertyDescriptor = function(obj, prop) {
        if (prop && (prop.includes('$cdc_') || prop.includes('$chrome_selenium'))) {
          return undefined;
        }
        return originalGetOwnPropertyDescriptor.call(this, obj, prop);
      };
    },

    /**
     * Block canvas fingerprinting
     */
    blockCanvasFingerprinting: function() {
      // Override toDataURL to add noise
      const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function(type, quality) {
        const context = this.getContext('2d');
        if (context) {
          // Add small random noise to canvas
          const imageData = context.getImageData(0, 0, this.width, this.height);
          const data = imageData.data;
          
          // Add minimal noise (1-2 pixels) to prevent fingerprinting
          for (let i = 0; i < data.length; i += 4) {
            // Randomly modify ~0.1% of pixels
            if (Math.random() < 0.001) {
              data[i] = Math.min(255, Math.max(0, data[i] + (Math.random() - 0.5) * 2)); // R
              data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + (Math.random() - 0.5) * 2)); // G
              data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + (Math.random() - 0.5) * 2)); // B
            }
          }
          
          context.putImageData(imageData, 0, 0);
        }
        
        return originalToDataURL.apply(this, arguments);
      };

      // Override toBlob to add noise
      const originalToBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
        const context = this.getContext('2d');
        if (context) {
          // Add small random noise to canvas
          const imageData = context.getImageData(0, 0, this.width, this.height);
          const data = imageData.data;
          
          // Add minimal noise (1-2 pixels) to prevent fingerprinting
          for (let i = 0; i < data.length; i += 4) {
            // Randomly modify ~0.1% of pixels
            if (Math.random() < 0.001) {
              data[i] = Math.min(255, Math.max(0, data[i] + (Math.random() - 0.5) * 2)); // R
              data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + (Math.random() - 0.5) * 2)); // G
              data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + (Math.random() - 0.5) * 2)); // B
            }
          }
          
          context.putImageData(imageData, 0, 0);
        }
        
        return originalToBlob.apply(this, arguments);
      };

      // Override getImageData to add noise when reading
      const originalGetImageData = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function(sx, sy, sw, sh) {
        const imageData = originalGetImageData.apply(this, arguments);
        const data = imageData.data;
        
        // Add minimal noise when reading canvas data
        for (let i = 0; i < data.length; i += 4) {
          if (Math.random() < 0.001) {
            data[i] = Math.min(255, Math.max(0, data[i] + (Math.random() - 0.5) * 2)); // R
            data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + (Math.random() - 0.5) * 2)); // G
            data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + (Math.random() - 0.5) * 2)); // B
          }
        }
        
        return imageData;
      };
    },

    /**
     * Block font fingerprinting
     */
    blockFontFingerprinting: function() {
      // Override document.fonts.check() to return consistent results
      if (document.fonts && document.fonts.check) {
        const originalCheck = document.fonts.check.bind(document.fonts);
        document.fonts.check = function(font, text) {
          // Always return true to prevent font enumeration
          return true;
        };
      }

      // Override document.fonts.load() to prevent font loading detection
      if (document.fonts && document.fonts.load) {
        const originalLoad = document.fonts.load.bind(document.fonts);
        document.fonts.load = function(font) {
          // Return resolved promise immediately
          return Promise.resolve([font]);
        };
      }

      // Override OffscreenCanvas measureText if available
      if (window.OffscreenCanvas) {
        const OriginalOffscreenCanvas = window.OffscreenCanvas;
        window.OffscreenCanvas = function(width, height) {
          const canvas = new OriginalOffscreenCanvas(width, height);
          const originalGetContext = canvas.getContext.bind(canvas);
          canvas.getContext = function(contextType, attributes) {
            const context = originalGetContext(contextType, attributes);
            if (context && contextType === '2d' && context.measureText) {
              const originalMeasureText = context.measureText.bind(context);
              context.measureText = function(text) {
                const metrics = originalMeasureText(text);
                // Add small random variation to prevent fingerprinting
                metrics.width += (Math.random() - 0.5) * 0.1;
                return metrics;
              };
            }
            return context;
          };
          return canvas;
        };
      }

      // Override CanvasRenderingContext2D.measureText() to add noise
      if (CanvasRenderingContext2D.prototype.measureText) {
        const originalMeasureText = CanvasRenderingContext2D.prototype.measureText;
        CanvasRenderingContext2D.prototype.measureText = function(text) {
          const metrics = originalMeasureText.apply(this, arguments);
          // Add small random variation to prevent fingerprinting
          metrics.width += (Math.random() - 0.5) * 0.1;
          return metrics;
        };
      }

      // Block font enumeration via CSS Font Loading API
      if (window.FontFace) {
        const OriginalFontFace = window.FontFace;
        window.FontFace = function(family, source, descriptors) {
          const fontFace = new OriginalFontFace(family, source, descriptors);
          // Override load() to always succeed
          const originalLoad = fontFace.load.bind(fontFace);
          fontFace.load = function() {
            return Promise.resolve(fontFace);
          };
          return fontFace;
        };
      }
    },

    /**
     * Initialize all fingerprinting protection
     */
    init: function() {
      this.blockPluginDetection();
      this.blockExtensionDetection();
      this.blockHardwareFingerprinting();
      this.blockScreenFingerprinting();
      this.blockPerformanceFingerprinting();
      this.blockAutomationDetection();
      this.blockCanvasFingerprinting();
      this.blockFontFingerprinting();
      console.log('[HA-StealthProxy] Browser fingerprinting protection activated');
    }
  };

})();

