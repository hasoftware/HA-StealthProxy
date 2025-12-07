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
    
    // Parse rule: TYPE, PATTERN, POLICY
    const parts = line.split(',').map(p => p.trim());
    if (parts.length < 2) continue;
    
    const ruleType = parts[0];
    const pattern = parts[1];
    const policy = parts[2] || 'PROXY';
    
    // Process rules that should use proxy (META, PROXY)
    // META is a proxy group, PROXY is direct proxy
    if (policy === 'META' || policy === 'PROXY') {
      rules.push({ type: ruleType, pattern, policy });
    }
    // Also handle DOMAIN type (exact match)
    if (ruleType === 'DOMAIN' && (policy === 'META' || policy === 'PROXY')) {
      rules.push({ type: 'DOMAIN', pattern, policy });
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
  const proxyType = (proxyConfig.type || 'http').toUpperCase();
  const proxyHost = proxyConfig.host || '127.0.0.1';
  const proxyPort = proxyConfig.port || 8080;
  const proxyString = `${proxyType} ${proxyHost}:${proxyPort}`;
  
  // Build domain lists
  const domainSuffixes = [];
  const domainKeywords = [];
  const domainExact = [];
  
  for (const rule of rules) {
    if (rule.type === 'DOMAIN-SUFFIX') {
      const pattern = rule.pattern.toLowerCase();
      if (!domainSuffixes.includes(pattern)) {
        domainSuffixes.push(pattern);
      }
    } else if (rule.type === 'DOMAIN-KEYWORD') {
      const pattern = rule.pattern.toLowerCase();
      if (!domainKeywords.includes(pattern)) {
        domainKeywords.push(pattern);
      }
    } else if (rule.type === 'DOMAIN') {
      const pattern = rule.pattern.toLowerCase();
      if (!domainExact.includes(pattern)) {
        domainExact.push(pattern);
      }
    }
    // Note: USER-AGENT rules cannot be checked in PAC script
    // IP-CIDR rules are also not supported in standard PAC
  }
  
  // Generate PAC script with optimized matching
  const pacScript = `
function FindProxyForURL(url, host) {
  // Convert to lowercase for matching
  const hostLower = host.toLowerCase();
  const urlLower = url.toLowerCase();
  
  // Exact domain matching
  const domainExact = ${JSON.stringify(domainExact)};
  for (let i = 0; i < domainExact.length; i++) {
    if (hostLower === domainExact[i]) {
      return '${proxyString}';
    }
  }
  
  // Domain suffix matching (e.g., facebook.com matches www.facebook.com)
  const domainSuffixes = ${JSON.stringify(domainSuffixes)};
  for (let i = 0; i < domainSuffixes.length; i++) {
    const suffix = domainSuffixes[i];
    if (hostLower === suffix || hostLower.endsWith('.' + suffix)) {
      return '${proxyString}';
    }
  }
  
  // Domain keyword matching (e.g., facebook matches any domain containing "facebook")
  const domainKeywords = ${JSON.stringify(domainKeywords)};
  for (let i = 0; i < domainKeywords.length; i++) {
    if (hostLower.indexOf(domainKeywords[i]) !== -1) {
      return '${proxyString}';
    }
  }
  
  // URL keyword matching (check full URL for keywords)
  for (let i = 0; i < domainKeywords.length; i++) {
    if (urlLower.indexOf(domainKeywords[i]) !== -1) {
      return '${proxyString}';
    }
  }
  
  // Default: Direct connection (as per ShadowRocket config: FINAL,DIRECT)
  return 'DIRECT';
}
`.trim();
  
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

