/**
 * VoltSpot - EV Charging Station Locator Logic
 * Coordinates Leaflet Map, Geolocation, Mock Data Generation, Geocoding Search,
 * Filtering, Route Simulation, Charging Calculator and LocalStorage.
 */

// Global State
const state = {
  currentUser: null,
  userLocation: { lat: 37.7749, lng: -122.4194 }, // Default: SF Downtown
  mapCenter: { lat: 37.7749, lng: -122.4194 },
  stations: [],
  filteredStations: [],
  savedStationIds: JSON.parse(localStorage.getItem('voltspot_favorites') || '[]'),
  selectedStation: null,
  activeFilters: {
    availableOnly: false,
    dcFastOnly: false,
    freeOnly: false,
    connectors: ['CCS', 'Tesla', 'Type 2', 'CHAdeMO'],
    networks: ['Tesla Supercharger', 'ChargePoint', 'EVgo', 'Electrify America'],
    minPower: 7
  },
  map: null,
  markers: [],
  userMarker: null,
  routeLine: null,
  isNavigating: false,
  navigationInterval: null
};

// Mock Constants for Data Generation
const STREET_NAMES = ['Pine', 'Bush', 'Geary', 'Sutter', 'Post', 'Market', 'Mission', 'Howard', 'Folsom', 'Harrison', 'Bryant', 'Brannan', 'Valencia', 'Guerrero', 'Dolores', 'Oak', 'Fell', 'Hayes', 'Fulton', 'Grove'];
const STATIONS_NETWORKS = ['Tesla Supercharger', 'ChargePoint', 'EVgo', 'Electrify America'];
const AMENITIES = [
  { name: 'Coffee', icon: 'coffee' },
  { name: 'Restrooms', icon: 'users' },
  { name: 'Shopping', icon: 'shopping-bag' },
  { name: 'WiFi', icon: 'wifi' },
  { name: 'Dining', icon: 'utensils' }
];

// Document Elements
const DOM = {
  searchInput: document.getElementById('search-input'),
  clearSearchBtn: document.getElementById('clear-search'),
  locateBtn: document.getElementById('locate-btn'),
  suggestionsBox: document.getElementById('search-suggestions'),
  stationList: document.getElementById('station-list'),
  savedList: document.getElementById('saved-station-list'),
  savedEmptyState: document.getElementById('saved-empty-state'),
  resultsCount: document.getElementById('results-count'),
  toggleFiltersBtn: document.getElementById('toggle-filters'),
  advancedFiltersBox: document.getElementById('advanced-filters-box'),
  applyFiltersBtn: document.getElementById('apply-filters'),
  powerSlider: document.getElementById('power-slider'),
  powerVal: document.getElementById('power-val'),
  themeToggleBtn: document.getElementById('theme-toggle'),
  detailsDrawer: document.getElementById('details-drawer'),
  drawerContent: document.getElementById('drawer-content'),
  closeDrawerBtn: document.getElementById('close-drawer'),
  routeCard: document.getElementById('route-card'),
  routeDestination: document.getElementById('route-destination-name'),
  routeDistance: document.getElementById('route-distance'),
  routeDuration: document.getElementById('route-duration'),
  simulateNavBtn: document.getElementById('simulate-nav-step'),
  closeRouteBtn: document.getElementById('close-route'),
  // Calculator Elements
  calcVehicle: document.getElementById('calc-vehicle'),
  customCapacityGroup: document.getElementById('custom-capacity-group'),
  customCapacity: document.getElementById('custom-capacity'),
  calcCurrent: document.getElementById('calc-current'),
  calcTarget: document.getElementById('calc-target'),
  calcPower: document.getElementById('calc-power'),
  calcRate: document.getElementById('calc-rate'),
  runCalculatorBtn: document.getElementById('run-calculator'),
  calcResults: document.getElementById('calculator-results'),
  resultTime: document.getElementById('result-time'),
  resultCost: document.getElementById('result-cost'),
  resultAddedKwh: document.getElementById('result-added-kwh'),
  // Auth Elements
  loginOverlay: document.getElementById('login-overlay'),
  loginForm: document.getElementById('login-form'),
  signupForm: document.getElementById('signup-form'),
  tabLoginBtn: document.getElementById('tab-login-btn'),
  tabSignupBtn: document.getElementById('tab-signup-btn'),
  guestLoginBtn: document.getElementById('guest-login-btn'),
  userProfileBadge: document.getElementById('user-profile-badge'),
  userAvatar: document.getElementById('user-avatar'),
  userName: document.getElementById('user-name'),
  logoutBtn: document.getElementById('logout-btn'),
  socialGoogle: document.getElementById('social-google'),
  socialApple: document.getElementById('social-apple')
};

// Initialize Application
window.addEventListener('DOMContentLoaded', () => {
  initMap();
  setupEventListeners();
  setupAuthListeners();
  checkUserSession();
  requestUserLocation();
  
  // Initialize Lucide Icons
  lucide.createIcons();
});

function checkUserSession() {
  const savedUser = localStorage.getItem('voltspot_user');
  if (savedUser) {
    loginUser(savedUser);
  } else {
    DOM.loginOverlay.classList.remove('hidden');
  }
}

function loginUser(username) {
  state.currentUser = username;
  localStorage.setItem('voltspot_user', username);
  
  // Hide overlay
  DOM.loginOverlay.classList.add('hidden');
  
  // Update Profile details in Header
  const displayLetter = username.trim().charAt(0).toUpperCase();
  DOM.userAvatar.textContent = displayLetter;
  DOM.userName.textContent = username;
  DOM.userProfileBadge.style.display = 'flex';
  
  // Refresh favorites view
  renderSavedStations();

  // Re-run icons initialization
  lucide.createIcons();
}

// Get list of registered users or set defaults
function getRegisteredUsers() {
  let users = JSON.parse(localStorage.getItem('voltspot_registered_users'));
  if (!users) {
    // Pre-populate with default account: admin@gmail.com / admin123
    users = [
      { name: 'Admin User', email: 'admin@gmail.com', password: 'password123' }
    ];
    localStorage.setItem('voltspot_registered_users', JSON.stringify(users));
  }
  return users;
}

function registerNewUser(name, email, password) {
  const users = getRegisteredUsers();
  users.push({ name, email, password });
  localStorage.setItem('voltspot_registered_users', JSON.stringify(users));
}

function showAuthError(message, isSuccess = false) {
  const errBox = document.getElementById('auth-error-msg');
  errBox.textContent = message;
  
  if (isSuccess) {
    errBox.style.color = 'var(--accent-green)';
    errBox.style.background = 'rgba(16, 185, 129, 0.08)';
    errBox.style.borderColor = 'rgba(16, 185, 129, 0.2)';
  } else {
    errBox.style.color = 'var(--accent-red)';
    errBox.style.background = 'rgba(239, 68, 68, 0.08)';
    errBox.style.borderColor = 'rgba(239, 68, 68, 0.2)';
  }
  
  errBox.style.display = 'block';
  
  // Re-trigger shake animation
  errBox.style.animation = 'none';
  errBox.offsetHeight; /* trigger reflow */
  errBox.style.animation = '';
}

function hideAuthError() {
  const errBox = document.getElementById('auth-error-msg');
  errBox.style.display = 'none';
}

function setupAuthListeners() {
  // Tabs toggle
  DOM.tabLoginBtn.addEventListener('click', () => {
    DOM.tabLoginBtn.classList.add('active');
    DOM.tabSignupBtn.classList.remove('active');
    DOM.loginForm.style.display = 'flex';
    DOM.signupForm.style.display = 'none';
    hideAuthError();
  });

  DOM.tabSignupBtn.addEventListener('click', () => {
    DOM.tabSignupBtn.classList.add('active');
    DOM.tabLoginBtn.classList.remove('active');
    DOM.signupForm.style.display = 'flex';
    DOM.loginForm.style.display = 'none';
    hideAuthError();
  });

  // Login Submit
  DOM.loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    // 1. Email Domain check
    if (!email.toLowerCase().endsWith('@gmail.com')) {
      showAuthError('Access Denied: Only @gmail.com email addresses are allowed.');
      return;
    }

    // 2. Credentials check
    const users = getRegisteredUsers();
    const matchedUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    
    if (!matchedUser) {
      showAuthError('Login Failed: Email address not registered.');
      return;
    }

    if (matchedUser.password !== password) {
      showAuthError('Login Failed: Incorrect password.');
      return;
    }

    // Success
    hideAuthError();
    loginUser(matchedUser.name);
  });

  // Signup Submit
  DOM.signupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;

    // 1. Email Domain check
    if (!email.toLowerCase().endsWith('@gmail.com')) {
      showAuthError('Registration Failed: Only @gmail.com email addresses are allowed.');
      return;
    }

    // 2. Email duplication check
    const users = getRegisteredUsers();
    if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
      showAuthError('Registration Failed: Email address already registered.');
      return;
    }

    // 3. Register user
    registerNewUser(name, email, password);
    showAuthError('Account registered successfully! Please log in below.', true);

    // Swap to Login tab automatically
    setTimeout(() => {
      DOM.tabLoginBtn.click();
      document.getElementById('login-email').value = email;
      document.getElementById('login-password').value = '';
      document.getElementById('login-password').focus();
    }, 1200);
  });

  // Social Buttons
  DOM.socialGoogle.addEventListener('click', () => {
    hideAuthError();
    loginUser('Google Rider');
  });

  DOM.socialApple.addEventListener('click', () => {
    hideAuthError();
    loginUser('Apple Rider');
  });

  // Guest login
  DOM.guestLoginBtn.addEventListener('click', (e) => {
    e.preventDefault();
    hideAuthError();
    loginUser('Guest Rider');
  });

  // Logout trigger
  DOM.logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('voltspot_user');
    state.currentUser = null;
    
    // Hide active components
    closeDetailsDrawer();
    cancelRoute();

    // Show login overlay
    DOM.userProfileBadge.style.display = 'none';
    DOM.loginOverlay.classList.remove('hidden');
    hideAuthError();
    
    // Reset forms
    DOM.loginForm.reset();
    DOM.signupForm.reset();
  });
}

// Initialize Leaflet Map
function initMap() {
  // Use CartoDB Dark Matter tile layer for premium dark theme look
  state.map = L.map('map', {
    zoomControl: false // Custom position or look overrides
  }).setView([state.mapCenter.lat, state.mapCenter.lng], 13);
  
  L.control.zoom({
    position: 'topright'
  }).addTo(state.map);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 20
  }).addTo(state.map);

  // Set up listener for map moves to regenerate/update markers
  state.map.on('moveend', () => {
    const center = state.map.getCenter();
    state.mapCenter = { lat: center.lat, lng: center.lng };
    // Only generate new ones if center has drifted noticeably (approx > 500m)
    if (getDistance(state.mapCenter.lat, state.mapCenter.lng, lastGeneratedCenter.lat, lastGeneratedCenter.lng) > 0.8) {
      generateMockStations(state.mapCenter);
    }
  });
}

// Track center of last generated mock data
let lastGeneratedCenter = { lat: 0, lng: 0 };

// Generate random realistic EV charging stations around coordinates
function generateMockStations(center) {
  lastGeneratedCenter = { ...center };
  const mockCount = 15 + Math.floor(Math.random() * 8);
  const tempStations = [];

  for (let i = 0; i < mockCount; i++) {
    // Offset coordinates within ~4km of center
    const latOffset = (Math.random() - 0.5) * 0.05;
    const lngOffset = (Math.random() - 0.5) * 0.07;
    const lat = center.lat + latOffset;
    const lng = center.lng + lngOffset;

    // Pick details
    const street = STREET_NAMES[Math.floor(Math.random() * STREET_NAMES.length)];
    const num = 100 + Math.floor(Math.random() * 2800);
    const name = `VoltSpot ${street} Station`;
    const address = `${num} ${street} St, City Area`;
    const network = STATIONS_NETWORKS[Math.floor(Math.random() * STATIONS_NETWORKS.length)];
    
    // Charger details
    const status = Math.random() > 0.75 ? 'occupied' : (Math.random() > 0.9 ? 'offline' : 'available');
    
    // Choose charger speeds depending on network type
    let powerLevels = [];
    let connectors = [];
    if (network === 'Tesla Supercharger') {
      powerLevels = [150, 250];
      connectors = ['Tesla'];
    } else if (network === 'Electrify America') {
      powerLevels = [150, 350];
      connectors = ['CCS', 'CHAdeMO'];
    } else if (network === 'EVgo') {
      powerLevels = [50, 100, 150];
      connectors = ['CCS', 'CHAdeMO'];
    } else { // ChargePoint
      powerLevels = [7, 11, 22, 50];
      connectors = ['CCS', 'Type 2'];
    }

    const mainPower = powerLevels[Math.floor(Math.random() * powerLevels.length)];
    const price = mainPower <= 22 ? 0.00 : (0.28 + Math.round(Math.random() * 20) / 100); // Free or 0.28-0.48 / kWh
    
    // Number of plugs
    const plugsTotal = 4 + Math.floor(Math.random() * 8);
    const plugsAvailable = status === 'available' ? (1 + Math.floor(Math.random() * (plugsTotal - 1))) : 0;

    // Select random amenities
    const shuffledAmenities = [...AMENITIES].sort(() => 0.5 - Math.random());
    const stationAmenities = shuffledAmenities.slice(0, 2 + Math.floor(Math.random() * 3));

    tempStations.push({
      id: `station-${Math.random().toString(36).substr(2, 9)}`,
      name,
      address,
      lat,
      lng,
      network,
      status,
      power: mainPower,
      price,
      plugsTotal,
      plugsAvailable,
      connectors,
      amenities: stationAmenities
    });
  }

  state.stations = tempStations;
  filterAndRenderStations();
}

// Request real geolocation, fallback to downtown SF if not permitted
function requestUserLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        state.userLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        state.mapCenter = { ...state.userLocation };
        
        // Pan map and place user marker
        state.map.setView([state.userLocation.lat, state.userLocation.lng], 13);
        updateUserMarker();
        generateMockStations(state.userLocation);
      },
      (error) => {
        console.warn('Geolocation blocked or failed. Using fallback location.', error);
        updateUserMarker();
        generateMockStations(state.mapCenter);
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  } else {
    updateUserMarker();
    generateMockStations(state.mapCenter);
  }
}

// Set up or update user marker on map
function updateUserMarker() {
  if (state.userMarker) {
    state.userMarker.setLatLng([state.userLocation.lat, state.userLocation.lng]);
  } else {
    const userIcon = L.divIcon({
      className: 'custom-user-marker',
      html: '<div class="user-radar-marker"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    
    state.userMarker = L.marker([state.userLocation.lat, state.userLocation.lng], {
      icon: userIcon,
      zIndexOffset: 1000
    }).addTo(state.map);
  }
}

// Event Listeners setup
function setupEventListeners() {
  // Quick Filters
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      const filter = chip.dataset.filter;
      chip.classList.toggle('active');
      
      if (filter === 'available') state.activeFilters.availableOnly = chip.classList.contains('active');
      if (filter === 'fast') state.activeFilters.dcFastOnly = chip.classList.contains('active');
      if (filter === 'free') state.activeFilters.freeOnly = chip.classList.contains('active');
      
      filterAndRenderStations();
    });
  });

  // Toggle Advanced Filters Panel
  DOM.toggleFiltersBtn.addEventListener('click', () => {
    DOM.toggleFiltersBtn.classList.toggle('active');
    const isVisible = DOM.advancedFiltersBox.style.display === 'block';
    DOM.advancedFiltersBox.style.display = isVisible ? 'none' : 'block';
  });

  // Apply Advanced Filters
  DOM.applyFiltersBtn.addEventListener('click', () => {
    // Get checked connectors
    const checkedConnectors = [];
    document.querySelectorAll('input[name="connector"]:checked').forEach(cb => {
      checkedConnectors.push(cb.value);
    });
    state.activeFilters.connectors = checkedConnectors;

    // Get checked networks
    const checkedNetworks = [];
    document.querySelectorAll('input[name="network"]:checked').forEach(cb => {
      checkedNetworks.push(cb.value);
    });
    state.activeFilters.networks = checkedNetworks;

    // Power
    state.activeFilters.minPower = parseInt(DOM.powerSlider.value);

    // Apply
    filterAndRenderStations();
    DOM.advancedFiltersBox.style.display = 'none';
    DOM.toggleFiltersBtn.classList.remove('active');
  });

  // Slider update label
  DOM.powerSlider.addEventListener('input', (e) => {
    const val = e.target.value;
    DOM.powerVal.textContent = val > 7 ? `${val} kW+` : 'Any';
  });

  // Tabs Navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const tabId = btn.dataset.tab;
      document.getElementById(`panel-${tabId}`).classList.add('active');
      
      if (tabId === 'saved') {
        renderSavedStations();
      }
    });
  });

  // Details Drawer Close
  DOM.closeDrawerBtn.addEventListener('click', closeDetailsDrawer);

  // Search Input Geocoding with debounce
  let searchTimeout = null;
  DOM.searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    if (query.length > 0) {
      DOM.clearSearchBtn.style.display = 'flex';
    } else {
      DOM.clearSearchBtn.style.display = 'none';
      DOM.suggestionsBox.style.display = 'none';
    }

    clearTimeout(searchTimeout);
    if (query.length > 2) {
      searchTimeout = setTimeout(() => fetchGeocodingSuggestions(query), 400);
    } else {
      DOM.suggestionsBox.style.display = 'none';
    }
  });

  DOM.clearSearchBtn.addEventListener('click', () => {
    DOM.searchInput.value = '';
    DOM.clearSearchBtn.style.display = 'none';
    DOM.suggestionsBox.style.display = 'none';
  });

  DOM.locateBtn.addEventListener('click', () => {
    requestUserLocation();
  });

  // Hide suggestions when clicking outside
  document.addEventListener('click', (e) => {
    if (!DOM.searchInput.contains(e.target) && !DOM.suggestionsBox.contains(e.target)) {
      DOM.suggestionsBox.style.display = 'none';
    }
  });

  // Theme Toggle Button
  DOM.themeToggleBtn.addEventListener('click', () => {
    document.body.classList.toggle('light-theme');
    document.body.classList.toggle('dark-theme');
  });

  // Close Active Route button
  DOM.closeRouteBtn.addEventListener('click', cancelRoute);

  // Route Simulation Demo button
  DOM.simulateNavBtn.addEventListener('click', simulateRouteNavigation);

  // Calculator custom capacity group display
  DOM.calcVehicle.addEventListener('change', (e) => {
    if (e.target.value === 'custom') {
      DOM.customCapacityGroup.style.display = 'flex';
    } else {
      DOM.customCapacityGroup.style.display = 'none';
    }
  });

  // Run calculator
  DOM.runCalculatorBtn.addEventListener('click', calculateEstimates);
}

// Fetch suggestions from Nominatim OpenStreetMap API
function fetchGeocodingSuggestions(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`;
  
  fetch(url, {
    headers: { 'Accept-Language': 'en' }
  })
    .then(res => res.json())
    .then(data => {
      if (data && data.length > 0) {
        DOM.suggestionsBox.innerHTML = '';
        data.forEach(item => {
          const div = document.createElement('div');
          div.className = 'suggestion-item';
          div.innerHTML = `<i data-lucide="map-pin"></i> <span>${item.display_name}</span>`;
          div.addEventListener('click', () => {
            const lat = parseFloat(item.lat);
            const lng = parseFloat(item.lon);
            
            // Pan Map
            state.mapCenter = { lat, lng };
            state.map.flyTo([lat, lng], 13, { duration: 1.5 });
            
            // Clear search UI
            DOM.suggestionsBox.style.display = 'none';
            DOM.searchInput.value = item.display_name.split(',')[0];
            
            // Regenerate
            generateMockStations(state.mapCenter);
          });
          DOM.suggestionsBox.appendChild(div);
        });
        DOM.suggestionsBox.style.display = 'block';
        lucide.createIcons();
      } else {
        DOM.suggestionsBox.style.display = 'none';
      }
    })
    .catch(err => console.error('Geocoding suggestions error:', err));
}

// Haversine formula to compute distance in km
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of Earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * 
    Math.sin(dLon/2) * Math.sin(dLon/2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  return R * c;
}

function deg2rad(deg) {
  return deg * (Math.PI / 180.0);
}

// Filter and Render stations
function filterAndRenderStations() {
  state.filteredStations = state.stations.filter(station => {
    // 1. Available check
    if (state.activeFilters.availableOnly && station.status !== 'available') return false;

    // 2. DC Fast check (50kW+)
    if (state.activeFilters.dcFastOnly && station.power < 50) return false;

    // 3. Free check
    if (state.activeFilters.freeOnly && station.price > 0) return false;

    // 4. Connectors intersect
    const hasConnector = station.connectors.some(conn => state.activeFilters.connectors.includes(conn));
    if (!hasConnector) return false;

    // 5. Network filter
    if (!state.activeFilters.networks.includes(station.network)) return false;

    // 6. Power rating filter
    if (station.power < state.activeFilters.minPower) return false;

    return true;
  });

  // Calculate distances from user location and sort
  state.filteredStations.forEach(station => {
    station.distance = getDistance(state.userLocation.lat, state.userLocation.lng, station.lat, station.lng);
  });
  state.filteredStations.sort((a, b) => a.distance - b.distance);

  // Update DOM count
  DOM.resultsCount.textContent = `${state.filteredStations.length} stations found`;

  // Render on Map and List
  renderMapMarkers();
  renderStationList(DOM.stationList, state.filteredStations);
}

// Render Leaflet Markers
function renderMapMarkers() {
  // Remove existing markers
  state.markers.forEach(m => state.map.removeLayer(m));
  state.markers = [];

  state.filteredStations.forEach(station => {
    const isAvailable = station.status === 'available';
    const isOccupied = station.status === 'occupied';
    
    // Choose icon markup based on status
    const statusClass = isAvailable ? 'marker-available' : (isOccupied ? 'marker-occupied' : 'marker-offline');
    const boltSVG = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    const customIcon = L.divIcon({
      className: 'custom-map-marker-container',
      html: `
        <div class="custom-map-marker ${statusClass}" id="marker-${station.id}">
          <div class="marker-pin"></div>
          <div class="marker-inner">${boltSVG}</div>
        </div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 36],
      popupAnchor: [0, -32]
    });

    const marker = L.marker([station.lat, station.lng], { icon: customIcon });
    
    // Set up Popup content
    const popupContent = `
      <div class="map-popup-card">
        <h4 style="font-weight:700;margin-bottom:4px;font-family:var(--font-family-display);">${station.name}</h4>
        <p style="font-size:11px;color:var(--color-text-secondary);margin-bottom:8px;">${station.network} &bull; ${station.power} kW</p>
        <button onclick="selectStationFromMap('${station.id}')" style="width:100%;border:none;background:var(--accent-blue);color:white;font-size:11px;padding:6px;border-radius:4px;font-weight:600;cursor:pointer;">View Station Details</button>
      </div>`;

    marker.bindPopup(popupContent);
    marker.addTo(state.map);
    
    // Link marker instance to state list
    marker.stationId = station.id;
    state.markers.push(marker);
  });
}

// Select station from map popup helper
window.selectStationFromMap = function(stationId) {
  const station = state.stations.find(s => s.id === stationId);
  if (station) {
    showStationDetails(station);
  }
};

// Render Station List in sidebar
function renderStationList(container, stationsList) {
  container.innerHTML = '';
  
  if (stationsList.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="info" class="empty-icon"></i>
        <h3>No Stations Match</h3>
        <p>Try adjusting your active filter parameters or search in a different area.</p>
      </div>`;
    lucide.createIcons();
    return;
  }

  stationsList.forEach(station => {
    const card = document.createElement('div');
    card.className = `station-card ${state.selectedStation?.id === station.id ? 'active' : ''}`;
    card.id = `card-${station.id}`;
    
    // Status Badge
    let badgeClass = 'badge-available';
    let statusText = 'Available';
    if (station.status === 'occupied') {
      badgeClass = 'badge-occupied';
      statusText = 'Occupied';
    } else if (station.status === 'offline') {
      badgeClass = 'badge-offline';
      statusText = 'Offline';
    }

    card.innerHTML = `
      <div class="card-header">
        <div class="card-title-group">
          <h3>${station.name}</h3>
          <span class="card-network">${station.network}</span>
        </div>
        <span class="status-badge ${badgeClass}">${statusText}</span>
      </div>
      <p class="card-address">${station.address}</p>
      <div class="card-footer">
        <div class="footer-left">
          <span class="footer-item"><i data-lucide="zap"></i> <span class="charger-rating ${station.power <= 22 ? 'slow' : ''}">${station.power} kW</span></span>
          <span class="footer-item"><i data-lucide="dollar-sign"></i> <span>${station.price === 0 ? 'Free' : `$${station.price.toFixed(2)}/kWh`}</span></span>
        </div>
        <span class="distance-tag">${station.distance.toFixed(1)} km</span>
      </div>
    `;

    card.addEventListener('click', () => {
      showStationDetails(station);
    });

    container.appendChild(card);
  });
  
  lucide.createIcons();
}

// Show station details in Drawer
function showStationDetails(station) {
  state.selectedStation = station;
  
  // Highlight card and pan map
  document.querySelectorAll('.station-card').forEach(c => c.classList.remove('active'));
  const card = document.getElementById(`card-${station.id}`);
  if (card) card.classList.add('active');

  state.map.setView([station.lat, station.lng], 15);

  // Open Drawer UI
  DOM.detailsDrawer.classList.add('open');

  // Populate Drawer Contents
  const isSaved = state.savedStationIds.includes(station.id);
  const saveBtnText = isSaved ? 'Saved' : 'Save Station';
  const saveBtnClass = isSaved ? 'action-btn btn-saved-active' : 'action-btn';
  const saveBtnIcon = isSaved ? 'check' : 'bookmark';
  
  // Connectors table markup
  let connectorRows = '';
  station.connectors.forEach(conn => {
    const isAvail = station.status === 'available';
    connectorRows += `
      <div class="connector-row">
        <div class="connector-type-col">
          <span class="connector-name">${conn}</span>
          <span class="connector-sub">Level 3 DC Fast</span>
        </div>
        <div class="connector-power-col">${station.power} kW</div>
        <div class="connector-status-col">
          <span class="connector-status-pill ${isAvail ? 'badge-available' : 'badge-occupied'}">
            ${isAvail ? 'Available' : 'In Use'}
          </span>
        </div>
      </div>`;
  });

  // Amenities tags
  let amenityTags = '';
  station.amenities.forEach(am => {
    amenityTags += `
      <div class="amenity-tag">
        <i data-lucide="${am.icon}"></i> ${am.name}
      </div>`;
  });

  DOM.drawerContent.innerHTML = `
    <div class="station-detail-hdr">
      <span class="status-badge ${station.status === 'available' ? 'badge-available' : (station.status === 'occupied' ? 'badge-occupied' : 'badge-offline')}">
        ${station.status}
      </span>
      <h2 class="station-detail-title">${station.name}</h2>
      <p class="station-detail-address"><i data-lucide="map-pin"></i> <span>${station.address}</span></p>
    </div>

    <div class="action-grid">
      <button class="action-btn btn-primary" onclick="drawRouteToSelected()">
        <i data-lucide="navigation"></i> Directions
      </button>
      <button class="${saveBtnClass}" onclick="toggleSaveStation('${station.id}')">
        <i data-lucide="${saveBtnIcon}"></i> <span>${saveBtnText}</span>
      </button>
    </div>

    <h3 class="section-title">Available Plugs</h3>
    <div class="connector-table">
      <div class="connector-row header">
        <span>Type</span>
        <span>Power</span>
        <span style="text-align:right;">Status</span>
      </div>
      ${connectorRows}
    </div>

    <h3 class="section-title">Amenities Nearby</h3>
    <div class="amenities-container">
      ${amenityTags}
    </div>

    <h3 class="section-title">Estimated Pricing</h3>
    <p style="font-size:13px;margin-bottom:24px;color:var(--color-text-secondary);">
      Charging session cost at this location is estimated at <strong style="color:var(--color-text-primary); font-size:14px;">${station.price === 0 ? 'Free' : `$${station.price.toFixed(2)} per kWh`}</strong>. Taxes and session startup fees may apply.
    </p>

    <button onclick="loadStationToCalculator()" style="width:100%;background:rgba(255,255,255,0.06);border:1px solid var(--border-glass);color:var(--color-text-primary);padding:10px;border-radius:var(--radius-md);font-weight:600;font-size:13px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:var(--transition-fast);">
      <i data-lucide="calculator" style="width:16px;height:16px;"></i> Estimate Time & Cost for this Station
    </button>
  `;
  
  lucide.createIcons();
}

function closeDetailsDrawer() {
  DOM.detailsDrawer.classList.remove('open');
  state.selectedStation = null;
  document.querySelectorAll('.station-card').forEach(c => c.classList.remove('active'));
}

// Toggle Station Bookmark Save/Remove
window.toggleSaveStation = function(stationId) {
  const index = state.savedStationIds.indexOf(stationId);
  if (index === -1) {
    state.savedStationIds.push(stationId);
  } else {
    state.savedStationIds.splice(index, 1);
  }
  
  // Save in local storage
  localStorage.setItem('voltspot_favorites', JSON.stringify(state.savedStationIds));
  
  // Refresh UI
  const station = state.stations.find(s => s.id === stationId);
  if (station && state.selectedStation?.id === stationId) {
    showStationDetails(station);
  }

  // Refresh saved list tab if open
  renderSavedStations();
};

// Render Bookmarks panel
function renderSavedStations() {
  const savedStations = state.stations.filter(s => state.savedStationIds.includes(s.id));
  
  if (savedStations.length === 0) {
    DOM.savedEmptyState.style.display = 'flex';
    DOM.savedList.style.display = 'none';
  } else {
    DOM.savedEmptyState.style.display = 'none';
    DOM.savedList.style.display = 'flex';
    
    // Sort saved stations by dynamic distance
    savedStations.forEach(s => {
      s.distance = getDistance(state.userLocation.lat, state.userLocation.lng, s.lat, s.lng);
    });
    savedStations.sort((a, b) => a.distance - b.distance);
    
    renderStationList(DOM.savedList, savedStations);
  }
}

// Load current station power rating and pricing to Calculator tab
window.loadStationToCalculator = function() {
  if (!state.selectedStation) return;
  
  // Navigate to calculator tab
  document.querySelector('.tab-btn[data-tab="calculator"]').click();
  
  // Set power rating option or custom value
  const powerVal = state.selectedStation.power;
  const selectPower = DOM.calcPower;
  let optionFound = false;
  
  for (let i = 0; i < selectPower.options.length; i++) {
    if (parseInt(selectPower.options[i].value) === powerVal) {
      selectPower.selectedIndex = i;
      optionFound = true;
      break;
    }
  }
  
  if (!optionFound) {
    // If not standard, pick closest power
    selectPower.value = powerVal > 150 ? "250" : (powerVal > 50 ? "150" : "50");
  }

  // Set pricing
  DOM.calcRate.value = state.selectedStation.price;
  
  // Estimate automatically
  calculateEstimates();
};

// Charging Calculator Equations
function calculateEstimates() {
  let batteryCap = parseFloat(DOM.calcVehicle.value);
  if (DOM.calcVehicle.value === 'custom') {
    batteryCap = parseFloat(DOM.customCapacity.value);
  }

  const currentPct = parseFloat(DOM.calcCurrent.value);
  const targetPct = parseFloat(DOM.calcTarget.value);
  const rate = parseFloat(DOM.calcRate.value);
  const power = parseFloat(DOM.calcPower.value);

  // Validate
  if (isNaN(batteryCap) || isNaN(currentPct) || isNaN(targetPct) || isNaN(rate) || isNaN(power)) {
    alert("Please fill out all numeric inputs with positive values.");
    return;
  }
  if (currentPct >= targetPct) {
    alert("Target percentage must be greater than current battery percentage.");
    return;
  }

  // Math estimation
  const kwhNeeded = batteryCap * ((targetPct - currentPct) / 100);
  
  // Charger efficiency curves (rough simulation: DC fast is slower at high SOC)
  let chargingSpeedCoeff = 0.9; // 90% average efficiency
  if (power > 50 && targetPct > 80) {
    // Charging curve throttle simulation
    chargingSpeedCoeff = 0.75; 
  } else if (power > 150) {
    chargingSpeedCoeff = 0.8;
  }

  const hours = kwhNeeded / (power * chargingSpeedCoeff);
  const totalMinutes = Math.round(hours * 60);
  const finalHours = Math.floor(totalMinutes / 60);
  const finalMinutes = totalMinutes % 60;
  
  const totalCost = kwhNeeded * rate;

  // Render
  DOM.resultTime.textContent = `${finalHours > 0 ? `${finalHours}h ` : ''}${finalMinutes}m`;
  DOM.resultCost.textContent = totalCost === 0 ? 'Free' : `$${totalCost.toFixed(2)}`;
  DOM.resultAddedKwh.textContent = `Adds ${kwhNeeded.toFixed(1)} kWh`;
  
  DOM.calcResults.style.display = 'grid';
}

// Draw polyline route to selected station
window.drawRouteToSelected = function() {
  if (!state.selectedStation) return;
  cancelRoute(); // Clean up current navigation simulation

  const user = [state.userLocation.lat, state.userLocation.lng];
  const dest = [state.selectedStation.lat, state.selectedStation.lng];

  // Draw simple path on map with a dynamic route curve or simple polyline
  // To make it look like a street grid route, we generate a small layout path or curved polyline
  const midLat = (user[0] + dest[0]) / 2;
  const midLng = (user[1] + dest[1]) / 2;
  
  // Create simulated grid path points (e.g. 90-degree turn)
  const routePoints = [
    user,
    [dest[0], user[1]], // Corner turn
    dest
  ];

  state.routeLine = L.polyline(routePoints, {
    color: '#3b82f6',
    weight: 5,
    opacity: 0.85,
    lineCap: 'round',
    lineJoin: 'round'
  }).addTo(state.map);

  // Zoom map to fit route bounds
  state.map.fitBounds(state.routeLine.getBounds(), { padding: [50, 50] });

  // Update Route overlay card information
  const distance = getDistance(user[0], user[1], dest[0], dest[1]);
  DOM.routeDestination.textContent = state.selectedStation.name;
  DOM.routeDistance.textContent = `${distance.toFixed(1)} km`;
  
  // Travel duration calculation: assume 40 km/h average city driving speed
  const speedKmh = 40;
  const travelHours = distance / speedKmh;
  const travelMins = Math.max(1, Math.round(travelHours * 60));
  DOM.routeDuration.textContent = `${travelMins} min${travelMins > 1 ? 's' : ''}`;

  DOM.routeCard.style.display = 'block';
  closeDetailsDrawer();
};

function cancelRoute() {
  if (state.routeLine) {
    state.map.removeLayer(state.routeLine);
    state.routeLine = null;
  }
  
  if (state.navigationInterval) {
    clearInterval(state.navigationInterval);
    state.navigationInterval = null;
  }

  state.isNavigating = false;
  DOM.routeCard.style.display = 'none';
  DOM.simulateNavBtn.innerHTML = '<i data-lucide="play"></i> Start Navigation Demo';
  updateUserMarker();
  lucide.createIcons();
}

// Route Navigation Simulation
function simulateRouteNavigation() {
  if (state.isNavigating) {
    // Pause navigation
    clearInterval(state.navigationInterval);
    state.isNavigating = false;
    DOM.simulateNavBtn.innerHTML = '<i data-lucide="play"></i> Resume Navigation';
    lucide.createIcons();
    return;
  }

  if (!state.routeLine) return;

  state.isNavigating = true;
  DOM.simulateNavBtn.innerHTML = '<i data-lucide="pause"></i> Pause Demo';
  lucide.createIcons();

  const points = state.routeLine.getLatLngs();
  
  // Interpolate intermediate coordinates for a smooth animation
  const animationSteps = [];
  const stepsPerSegment = 40;

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i+1];
    
    for (let j = 0; j < stepsPerSegment; j++) {
      const ratio = j / stepsPerSegment;
      animationSteps.push({
        lat: p1.lat + (p2.lat - p1.lat) * ratio,
        lng: p1.lng + (p2.lng - p1.lng) * ratio
      });
    }
  }
  // Add final destination
  animationSteps.push({ lat: points[points.length-1].lat, lng: points[points.length-1].lng });

  let currentStep = 0;
  
  state.navigationInterval = setInterval(() => {
    if (currentStep >= animationSteps.length) {
      // Arrived at destination
      clearInterval(state.navigationInterval);
      state.isNavigating = false;
      DOM.simulateNavBtn.innerHTML = '<i data-lucide="check"></i> Arrived!';
      lucide.createIcons();
      
      // Auto open station details
      if (state.selectedStation) {
        showStationDetails(state.selectedStation);
      }
      return;
    }

    const currentLoc = animationSteps[currentStep];
    
    // Update user marker position
    if (state.userMarker) {
      state.userMarker.setLatLng([currentLoc.lat, currentLoc.lng]);
    }
    
    // Smooth pan map alongside user
    state.map.panTo([currentLoc.lat, currentLoc.lng]);

    // Recalculate remaining distance to destination
    const dest = points[points.length - 1];
    const remDistance = getDistance(currentLoc.lat, currentLoc.lng, dest.lat, dest.lng);
    DOM.routeDistance.textContent = `${remDistance.toFixed(1)} km`;

    const speedKmh = 40;
    const remHours = remDistance / speedKmh;
    const remMins = Math.max(1, Math.round(remHours * 60));
    DOM.routeDuration.textContent = `${remMins} min${remMins > 1 ? 's' : ''}`;

    currentStep++;
  }, 100); // 100ms interval for smooth fluid movement
}
