/* ===========================
   LOCATION, GPS & MAP FUNCTIONALITY
   ===========================
   Vendor: Esri ArcGIS Location Platform via Esri Leaflet.
   - Pencarian tempat  : Esri World GeocodeServer (findAddressCandidates)
   - Reverse geocode   : Esri World GeocodeServer (reverseGeocode)
   - Basemap           : Esri Streets (peta jalan) + Imagery/ImageryLabels (satelit)

   API key ada di js/esri-config.js (window.ESRI_CONFIG.apiKey).
*/

let lastPlaceImage = null;
let lastPlaceName = '';

function esriKey() {
  return (window.ESRI_CONFIG && window.ESRI_CONFIG.apiKey) || '';
}

/* Pesan singkat ke pengguna (memakai showToast di app.js bila tersedia) */
function showLocationNotice(message) {
  if (typeof showToast === 'function') {
    showToast(message, 'error');
  } else {
    console.warn(message);
  }
}

/* Esri mengembalikan error (mis. 498/499 token tidak valid) di dalam JSON, bukan lewat status HTTP */
function handleEsriError(data) {
  if (data && data.error) {
    const code = data.error.code;
    console.error('Esri error:', data.error);
    if (code === 498 || code === 499 || code === 403) {
      showLocationNotice('API key Esri ditolak. Periksa key dan domain yang diizinkan.');
    } else {
      showLocationNotice('Layanan lokasi Esri gagal (kode ' + code + ').');
    }
    return true;
  }
  return false;
}

function updateMarkerPopup() {
  if (!mapMarker) return;
  let html = '';
  if (lastPlaceImage) html += '<img src="' + lastPlaceImage + '" style="width:100%;height:110px;object-fit:cover;border-radius:8px;display:block;margin-bottom:6px;" />';
  html += '<b>' + (lastPlaceName || 'Lokasi terpilih') + '</b><br/><small>' + currentLat.toFixed(5) + ', ' + currentLon.toFixed(5) + '</small>';
  mapMarker.bindPopup(html);
}

let mapInstance = null;
let mapMarker = null;
let currentLat = -7.605;
let currentLon = 111.905;
let gpsWatchId = null;
let followGPS = false;
let debounceTimer = null;

function emitLocationValueChanged(value) {
  document.dispatchEvent(new CustomEvent('reko:location-updated', {
    detail: { value }
  }));
}

function debounceReverseGeocode(lat, lon, delay = 700) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    reverseGeocode(lat, lon);
  }, delay);
}

/* ---- ESRI FORWARD GEOCODE (pencarian tempat) ---- */
async function esriFindCandidates(query) {
  const key = esriKey();
  const params = new URLSearchParams({
    f: 'json',
    token: key,
    SingleLine: query,
    maxLocations: '3',
    outFields: 'Match_addr,PlaceName,Addr_type',
    forStorage: 'false',
    location: currentLon + ',' + currentLat,
    countryCode: 'ID'
  });
  const url = 'https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?' + params.toString();
  const res = await fetch(url);
  const data = await res.json();
  if (handleEsriError(data)) return [];
  return (data && data.candidates) || [];
}

async function searchLocation(query, suggestionsBox, locInput, gpsFollowBtn, mapInstance) {
  try {
    const candidates = await esriFindCandidates(query);
    let results = candidates.map(function(c) {
      const name = (c.attributes && (c.attributes.PlaceName || c.attributes.Match_addr)) || c.address || 'Lokasi';
      return {
        display_name: c.address || name,
        lat: String(c.location.y),
        lon: String(c.location.x),
        name: name
      };
    });

    results = results.slice(0, 3);

    if (!Array.isArray(results) || !results.length) {
      suggestionsBox.style.display = 'none';
      return;
    }

    suggestionsBox.innerHTML = '';
    results.forEach(item => {
      const div = document.createElement('div');
      div.className = 'suggestion-item';
      div.style.display = 'flex';
      div.style.alignItems = 'center';
      div.style.gap = '10px';

      const ph = document.createElement('span');
      ph.textContent = 'LOC';
      ph.style.width = '48px';
      ph.style.height = '48px';
      ph.style.display = 'flex';
      ph.style.alignItems = 'center';
      ph.style.justifyContent = 'center';
      ph.style.fontSize = '11px';
      ph.style.fontWeight = '700';
      ph.style.background = 'rgba(255,255,255,.08)';
      ph.style.borderRadius = '8px';
      ph.style.flexShrink = '0';
      div.appendChild(ph);

      const txt = document.createElement('div');
      txt.style.minWidth = '0';
      const titleEl = document.createElement('div');
      titleEl.textContent = item.name || (item.display_name || '').split(',')[0];
      titleEl.style.fontWeight = '600';
      titleEl.style.whiteSpace = 'nowrap';
      titleEl.style.overflow = 'hidden';
      titleEl.style.textOverflow = 'ellipsis';
      const subEl = document.createElement('div');
      subEl.textContent = item.display_name;
      subEl.style.fontSize = '0.72rem';
      subEl.style.opacity = '0.75';
      subEl.style.whiteSpace = 'nowrap';
      subEl.style.overflow = 'hidden';
      subEl.style.textOverflow = 'ellipsis';
      txt.appendChild(titleEl);
      txt.appendChild(subEl);
      div.appendChild(txt);

      div.onclick = () => {
        followGPS = false;
        stopFollowGPS();
        gpsFollowBtn.textContent = 'Ikuti GPS: OFF';

        locInput.value = item.display_name + '\n(' + parseFloat(item.lat).toFixed(5) + ', ' + parseFloat(item.lon).toFixed(5) + ')';
        emitLocationValueChanged(locInput.value);
        suggestionsBox.style.display = 'none';

        currentLat = parseFloat(item.lat);
        currentLon = parseFloat(item.lon);
        lastPlaceImage = null;
        lastPlaceName = item.name || (item.display_name || '').split(',')[0];

        if (mapInstance) {
          mapInstance.setView([currentLat, currentLon], 16);
          if (mapMarker) mapMarker.setLatLng([currentLat, currentLon]);
        }
      };
      suggestionsBox.appendChild(div);
    });
    suggestionsBox.style.display = 'block';
  } catch (err) {
    console.error('Autocomplete error:', err);
    suggestionsBox.style.display = 'none';
  }
}

/* ---- ESRI REVERSE GEOCODE ---- */
async function reverseGeocode(lat, lon) {
  try {
    const key = esriKey();
    const params = new URLSearchParams({
      f: 'json',
      token: key,
      location: lon + ',' + lat,
      langCode: 'id',
      outSR: '4326'
    });
    const url = 'https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?' + params.toString();
    const res = await fetch(url);
    const data = await res.json();
    handleEsriError(data);

    const addr = data && data.address;
    const label = addr && (addr.Match_addr || addr.LongLabel || addr.Address);
    if (!label) throw 'No address';

    const cleanAddress = label.split(',').slice(0, 4).join(',').trim();
    const locValue = cleanAddress + '\n(' + lat.toFixed(5) + ', ' + lon.toFixed(5) + ')';
    lastPlaceName = cleanAddress.split(',')[0] || lastPlaceName;
    updateMarkerPopup();
    document.getElementById('locInput').value = locValue;
    emitLocationValueChanged(locValue);
  } catch {
    const locValue = '(' + lat.toFixed(5) + ', ' + lon.toFixed(5) + ')';
    document.getElementById('locInput').value = locValue;
    emitLocationValueChanged(locValue);
  }
}

function startFollowGPS() {
  if (!navigator.geolocation) {
    alert('GPS tidak didukung');
    return;
  }

  gpsWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      currentLat = pos.coords.latitude;
      currentLon = pos.coords.longitude;

      if (mapInstance) {
        mapInstance.setView([currentLat, currentLon], 17);
        if (mapMarker) mapMarker.setLatLng([currentLat, currentLon]);
      }

      debounceReverseGeocode(currentLat, currentLon);
    },
    () => alert('Gagal akses GPS'),
    { enableHighAccuracy: true }
  );
}

function stopFollowGPS() {
  if (gpsWatchId) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
  }
}

function setupGPSButton(gpsBtn, gpsFollowBtn) {
  gpsBtn.addEventListener('click', () => {
    followGPS = false;
    stopFollowGPS();
    gpsFollowBtn.textContent = 'Ikuti GPS: OFF';

    if (!navigator.geolocation) return alert('GPS tidak didukung');

    gpsBtn.innerHTML = 'Mencari...';
    navigator.geolocation.getCurrentPosition(async (p) => {
      currentLat = p.coords.latitude;
      currentLon = p.coords.longitude;

      await reverseGeocode(currentLat, currentLon);
      gpsBtn.innerHTML = 'Cek GPS';

      if (mapInstance) {
        mapInstance.setView([currentLat, currentLon], 16);
        if (mapMarker) mapMarker.setLatLng([currentLat, currentLon]);
      }
    }, (err) => {
      alert('Gagal akses GPS.');
      gpsBtn.innerHTML = 'Cek GPS';
    }, { enableHighAccuracy: true });
  });

  gpsFollowBtn.addEventListener('click', () => {
    followGPS = !followGPS;
    gpsFollowBtn.textContent = followGPS ? 'Ikuti GPS: ON' : 'Ikuti GPS: OFF';
    if (followGPS) startFollowGPS();
    else stopFollowGPS();
  });
}

/* ---- ESRI BASEMAP ---- */
function initLeafletMap() {
  if (mapInstance) return;
  const key = esriKey();

  mapInstance = L.map('mapContainer').setView([currentLat, currentLon], 13);

  let streets;
  let satellite = null;

  try {
    if (!key) throw new Error('API key Esri kosong');
    streets = L.esri.Vector.vectorBasemapLayer('ArcGIS:Streets', { apikey: key });
  } catch (err) {
    console.error('Basemap Esri gagal, memakai OpenStreetMap:', err);
    showLocationNotice('Peta Esri gagal dimuat, memakai peta OpenStreetMap.');
    streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
  }

  try {
    const imagery = L.esri.basemapLayer('Imagery');
    const imageryLabels = L.esri.basemapLayer('ImageryLabels');
    satellite = L.layerGroup([imagery, imageryLabels]);
  } catch (err) {
    console.error('Satelit gagal dibuat:', err);
    showLocationNotice('Layer satelit gagal dimuat.');
  }

  streets.addTo(mapInstance);
  const baseLayers = { 'Peta Jalan': streets };
  if (satellite) baseLayers['Satelit'] = satellite;
  L.control.layers(baseLayers, null, { position: 'topright' }).addTo(mapInstance);

  /* ---- Pencarian lokasi di peta (Esri Geocoder) ---- */
  try {
    const searchControl = L.esri.Geocoding.geosearch({
      position: 'topleft',
      placeholder: 'Cari lokasi...',
      useMapBounds: false,
      providers: [
        L.esri.Geocoding.arcgisOnlineProvider({
          apikey: key,
          countries: 'IDN'
        })
      ]
    }).addTo(mapInstance);

    searchControl.on('results', (data) => {
      if (!data || !data.results || !data.results.length) return;
      const r = data.results[0];
      const props = r.properties || {};
      lastPlaceImage = null;
      lastPlaceName = props.PlaceName || (r.text || '').split(',')[0] || lastPlaceName;
      mapInstance.setView([r.latlng.lat, r.latlng.lng], 16);
      updateMarkerPosition(r.latlng.lat, r.latlng.lng);
    });
  } catch (err) {
    console.error('Pencarian peta Esri gagal dibuat:', err);
  }

  mapInstance.on('click', (e) => {
    updateMarkerPosition(e.latlng.lat, e.latlng.lng);
  });
}

function updateMarkerPosition(lat, lon) {
  currentLat = lat;
  currentLon = lon;
  followGPS = false;
  stopFollowGPS();

  const gpsFollowBtn = document.getElementById('gpsFollowBtn');
  if (gpsFollowBtn) gpsFollowBtn.textContent = 'Ikuti GPS: OFF';

  if (mapMarker) {
    mapMarker.setLatLng([lat, lon]);
  } else {
    mapMarker = L.marker([lat, lon], { draggable: true }).addTo(mapInstance);
    updateMarkerPopup();
    mapMarker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      currentLat = pos.lat;
      currentLon = pos.lng;

      followGPS = false;
      stopFollowGPS();

      if (gpsFollowBtn) gpsFollowBtn.textContent = 'Ikuti GPS: OFF';
      debounceReverseGeocode(currentLat, currentLon);
    });
  }

  debounceReverseGeocode(lat, lon);
}

function setupMapButton(mapBtn, mapModal, closeMapBtn, gpsFollowBtn) {
  mapBtn.addEventListener('click', () => {
    mapModal.style.display = 'flex';
    setTimeout(() => {
      initLeafletMap();
      mapInstance.invalidateSize();
      mapInstance.setView([currentLat, currentLon], 15);

      if (mapMarker) {
        mapMarker.setLatLng([currentLat, currentLon]);
      } else {
        mapMarker = L.marker([currentLat, currentLon], { draggable: true }).addTo(mapInstance);
        updateMarkerPopup();
        mapMarker.on('dragend', (e) => {
          const pos = e.target.getLatLng();
          currentLat = pos.lat;
          currentLon = pos.lng;

          followGPS = false;
          stopFollowGPS();

          if (gpsFollowBtn) gpsFollowBtn.textContent = 'Ikuti GPS: OFF';
          debounceReverseGeocode(currentLat, currentLon);
        });
      }
    }, 200);
  });

  closeMapBtn.addEventListener('click', () => {
    followGPS = false;
    stopFollowGPS();
    gpsFollowBtn.textContent = 'Ikuti GPS: OFF';
    mapModal.style.display = 'none';
  });
}

function setupLocationInput(locInput, suggestionsBox, gpsFollowBtn) {
  let searchDebounce = null;

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.location-wrapper')) {
      suggestionsBox.style.display = 'none';
    }
  });

  locInput.addEventListener('input', () => {
    followGPS = false;
    stopFollowGPS();
    gpsFollowBtn.textContent = 'Ikuti GPS: OFF';

    const query = locInput.value.split('\n')[0].replace(/[^\w\s.,-]/gi, '').trim();

    if (query.length < 3) {
      suggestionsBox.style.display = 'none';
      return;
    }

    if (searchDebounce) clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      searchLocation(query, suggestionsBox, locInput, gpsFollowBtn, mapInstance);
    }, 500);
  });

  locInput.addEventListener('scroll', () => {
    suggestionsBox.style.display = 'none';
  });
}
