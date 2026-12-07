/* ===========================
   ESRI ARCGIS LOCATION PLATFORM CONFIG
   ===========================
   API key Esri. Dipakai untuk basemap tiles (Street/Imagery)
   dan geocoding (forward + reverse) lewat Esri Leaflet.

   PENTING: key ini DIBATASI REFERER ke domain:
     https://reko2stamp-kolase.web.app/
   Artinya geocoding HANYA berhasil bila halaman dijalankan dari domain itu
   (atau domain yang terdaftar di dashboard Esri). Dari localhost akan 498.

   JANGAN commit key ini ke repo publik.
*/
window.ESRI_CONFIG = {
  apiKey: 'AAPTaKzxakIc1f1aTMXfn57S1Mw..kY9uDB7oEE8cUHGi096hZwaVNzO0m10BH5-6VFrlFzfnexYaIhWo-uEwxR8-W9v0dAjsd2SzzTT7ZfhVZucSpv8bRX3h0wtQVvthI_mvmdcNtEOaz73f9NzwQ9arZGRgjf6s0FQgiqBpulk1Qb4-szyuqhZNO3oI0xQ1-rWyRrTkRI55oLeSjEFuRr03HVTdSgHRVw4TtpSEBLHmr6m8vpBAh37hP016TjGUMvc1iF0al2FK7kZj_w..AT1_hjWcgpVY',
  basemap: 'streets-navigation-vector',
  center: [-7.605, 111.905],
  // Perkiraan kadaluarsa API key (~1 tahun sejak dibuat). Ubah bila key dirotasi.
  expiresAt: '2027-12-07'
};
