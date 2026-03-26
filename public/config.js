// config.js - Central configuration for all frontend pages
const CONFIG = {
    // Detect if we're on localhost or 127.0.0.1
    API_BASE: window.location.hostname === '127.0.0.1' 
        ? 'http://127.0.0.1:3000' 
        : 'http://localhost:3000',
    
    APP_NAME: 'UCU Innovators Hub'
};

console.log('🔧 Config loaded:', {
    hostname: window.location.hostname,
    apiBase: CONFIG.API_BASE
});