/* ===========================
   ESRI ARCGIS LOCATION PLATFORM CONFIG
   ===========================
   API key TIDAK ditulis di file ini.
   Key dibaca dari window.ESRI_API_KEY yang diisi oleh js/esri-key.js:
     - Lokal  : server.js membuat js/esri-key.js dari ESRI_API_KEY di file .env
     - Deploy : workflow GitHub membuat js/esri-key.js dari secret ESRI_API_KEY
   js/esri-key.js ada di .gitignore dan tidak boleh di-commit.

   CATATAN: key dibatasi REFERER di dashboard Esri. Pastikan domain tempat
   aplikasi dijalankan (mis. https://reko2stamp-kolase.web.app/ dan
   http://localhost:8000/ untuk uji lokal) sudah terdaftar, jika tidak
   geocoding dan tile peta akan gagal (kode 498/499).
*/
window.ESRI_CONFIG = {
  apiKey: window.ESRI_API_KEY || '',
  basemap: 'streets-navigation-vector',
  center: [-7.605, 111.905],
  // Perkiraan kadaluarsa API key. Ubah bila key dirotasi.
  expiresAt: '2027-12-07'
};
