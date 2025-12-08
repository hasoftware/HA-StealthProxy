// ===== ShadowRocket Config Parser =====
// Converts ShadowRocket config to PAC script

/**
 * Parse ShadowRocket config file and convert to PAC script
 * @param {string} configText - ShadowRocket config content
 * @param {Object} proxyConfig - Proxy configuration {type, host, port}
 * @returns {string} PAC script
 */
function parseShadowRocketToPAC(configText, proxyConfig) {
  const lines = configText.split('\n');
  const rules = [];
  let inRuleSection = false;
  
  // Parse rules from config
  for (let line of lines) {
    line = line.trim();
    
    // Skip comments and empty lines
    if (!line || line.startsWith('#') || line.startsWith('[')) {
      if (line === '[Rule]') {
        inRuleSection = true;
      } else if (line.startsWith('[')) {
        inRuleSection = false;
      }
      continue;
    }
    
    if (!inRuleSection) continue;
    
    // Skip special rules that can't be converted to PAC (AND, OR, NOT, etc.)
    const specialRuleTypes = ['AND', 'OR', 'NOT', 'FINAL'];
    const parts = line.split(',').map(p => p.trim());
    if (parts.length < 2) continue;
    
    const ruleType = parts[0];
    
    // Skip special rules that can't be converted to PAC
    if (specialRuleTypes.includes(ruleType)) {
      continue;
    }
    
    const pattern = parts[1];
    const policy = parts[2] || 'PROXY';
    
    // Process rules that should use proxy (META, PROXY)
    // META is a proxy group, PROXY is direct proxy
    if (policy === 'META' || policy === 'PROXY') {
      // Only process DOMAIN-related rules that can be converted to PAC
      if (ruleType === 'DOMAIN-SUFFIX' || ruleType === 'DOMAIN-KEYWORD' || ruleType === 'DOMAIN') {
        rules.push({ type: ruleType, pattern, policy });
      }
    }
  }
  
  // Generate PAC script
  return generatePACScript(rules, proxyConfig);
}

/**
 * Generate PAC script from rules
 * @param {Array} rules - Array of rule objects {type, pattern, policy}
 * @param {Object} proxyConfig - Proxy configuration
 * @returns {string} PAC script
 */
function generatePACScript(rules, proxyConfig) {
  const proxyType = (proxyConfig.type || 'http').toLowerCase();
  const proxyHost = proxyConfig.host || '127.0.0.1';
  const proxyPort = proxyConfig.port || 8080;
  
  // Convert proxy type to PAC format
  // PAC standard: PROXY for HTTP, HTTPS for HTTPS, SOCKS5 for SOCKS5
  let pacProxyType;
  if (proxyType === 'http' || proxyType === 'https') {
    pacProxyType = 'PROXY'; // Use PROXY for HTTP/HTTPS (standard PAC format)
  } else if (proxyType === 'socks5' || proxyType === 'socks') {
    pacProxyType = 'SOCKS5';
  } else {
    pacProxyType = 'PROXY'; // Default to PROXY
  }
  
  const proxyString = `${pacProxyType} ${proxyHost}:${proxyPort}`;
  
  // Build domain lists
  const domainSuffixes = [];
  const domainKeywords = [];
  const domainExact = [];
  
  for (const rule of rules) {
    if (rule.type === 'DOMAIN-SUFFIX') {
      let pattern = rule.pattern.toLowerCase();
      // Convert IDN (Internationalized Domain Names) to ASCII/Punycode if needed
      // For now, just ensure it's ASCII compatible
      if (/[^\x00-\x7F]/.test(pattern)) {
        // If contains non-ASCII, try to convert to Punycode
        // Note: This is a simplified approach - full Punycode conversion would require a library
        console.warn(`[ShadowRocket Parser] Domain contains non-ASCII: ${pattern}`);
        // Remove non-ASCII characters for now
        pattern = pattern.replace(/[^\x00-\x7F]/g, '');
      }
      if (pattern && !domainSuffixes.includes(pattern)) {
        domainSuffixes.push(pattern);
      }
    } else if (rule.type === 'DOMAIN-KEYWORD') {
      let pattern = rule.pattern.toLowerCase();
      // Ensure ASCII only
      if (/[^\x00-\x7F]/.test(pattern)) {
        pattern = pattern.replace(/[^\x00-\x7F]/g, '');
      }
      if (pattern && !domainKeywords.includes(pattern)) {
        domainKeywords.push(pattern);
      }
    } else if (rule.type === 'DOMAIN') {
      let pattern = rule.pattern.toLowerCase();
      // Ensure ASCII only
      if (/[^\x00-\x7F]/.test(pattern)) {
        pattern = pattern.replace(/[^\x00-\x7F]/g, '');
      }
      if (pattern && !domainExact.includes(pattern)) {
        domainExact.push(pattern);
      }
    }
    // Note: USER-AGENT rules cannot be checked in PAC script
    // IP-CIDR rules are also not supported in standard PAC
  }
  
  // Generate PAC script with optimized matching
  // Ensure proxyString is properly escaped for template literal
  const escapedProxyString = proxyString.replace(/'/g, "\\'");
  
  const pacScript = `function FindProxyForURL(url, host) {
  // Convert to lowercase for matching
  var hostLower = host.toLowerCase();
  var urlLower = url.toLowerCase();
  
  // Exact domain matching
  var domainExact = ${JSON.stringify(domainExact)};
  for (var i = 0; i < domainExact.length; i++) {
    if (hostLower === domainExact[i]) {
      return '${escapedProxyString}';
    }
  }
  
  // Domain suffix matching (e.g., facebook.com matches www.facebook.com)
  var domainSuffixes = ${JSON.stringify(domainSuffixes)};
  for (var i = 0; i < domainSuffixes.length; i++) {
    var suffix = domainSuffixes[i];
    if (hostLower === suffix) {
      return '${escapedProxyString}';
    }
    // Check if host ends with '.' + suffix (compatible with older PAC environments)
    var suffixWithDot = '.' + suffix;
    if (hostLower.length >= suffixWithDot.length && 
        hostLower.substring(hostLower.length - suffixWithDot.length) === suffixWithDot) {
      return '${escapedProxyString}';
    }
  }
  
  // Domain keyword matching (e.g., facebook matches any domain containing "facebook")
  var domainKeywords = ${JSON.stringify(domainKeywords)};
  for (var i = 0; i < domainKeywords.length; i++) {
    if (hostLower.indexOf(domainKeywords[i]) !== -1) {
      return '${escapedProxyString}';
    }
  }
  
  // URL keyword matching (check full URL for keywords)
  for (var i = 0; i < domainKeywords.length; i++) {
    if (urlLower.indexOf(domainKeywords[i]) !== -1) {
      return '${escapedProxyString}';
    }
  }
  
  // Default: Direct connection (as per ShadowRocket config: FINAL,DIRECT)
  return 'DIRECT';
}`;
  
  return pacScript;
}

/**
 * Parse ShadowRocket config from file content
 * @param {string} configText - Config file content
 * @returns {Object} Parsed config with rules
 */
function parseShadowRocketConfig(configText) {
  const lines = configText.split('\n');
  const config = {
    general: {},
    proxyGroups: [],
    rules: [],
    hosts: {},
    urlRewrite: []
  };
  
  let currentSection = null;
  
  for (let line of lines) {
    line = line.trim();
    
    // Skip empty lines
    if (!line) continue;
    
    // Section headers
    if (line.startsWith('[') && line.endsWith(']')) {
      currentSection = line.slice(1, -1).toLowerCase();
      continue;
    }
    
    // Skip comments
    if (line.startsWith('#')) continue;
    
    // Parse based on section
    if (currentSection === 'general') {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        config.general[key.trim()] = valueParts.join('=').trim();
      }
    } else if (currentSection === 'proxy group') {
      config.proxyGroups.push(line);
    } else if (currentSection === 'rule') {
      const parts = line.split(',').map(p => p.trim());
      if (parts.length >= 2) {
        config.rules.push({
          type: parts[0],
          pattern: parts[1],
          policy: parts[2] || 'DIRECT'
        });
      }
    } else if (currentSection === 'host') {
      const [host, ip] = line.split('=').map(p => p.trim());
      if (host && ip) {
        config.hosts[host] = ip;
      }
    } else if (currentSection === 'url rewrite') {
      config.urlRewrite.push(line);
    }
  }
  
  return config;
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseShadowRocketToPAC,
    generatePACScript,
    parseShadowRocketConfig
  };
}

