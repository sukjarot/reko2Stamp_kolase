/* ===========================
   API KEY EXPIRY NOTICE
   ===========================
   Menampilkan notifikasi kecil di halaman web untuk mengingatkan
   tanggal kadaluarsa API key Esri (window.ESRI_CONFIG.expiresAt).

   - Selalu tampil sebagai pengingat tanggal.
   - Gaya netral saat masih jauh, kuning saat <=30 hari, merah saat lewat.
   - Bisa ditutup, dan status tutup diingat per-hari agar tidak mengganggu.
*/
(function () {
  function parseDate(str) {
    if (!str) return null;
    const d = new Date(str + 'T00:00:00');
    return isNaN(d.getTime()) ? null : d;
  }

  function injectStyles() {
    if (document.getElementById('apiKeyNoticeStyles')) return;
    const style = document.createElement('style');
    style.id = 'apiKeyNoticeStyles';
    style.textContent = `
      .apikey-notice {
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 9999;
        max-width: 300px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border-radius: var(--neu-radius-sm, 14px);
        background: var(--neu-bg, #E0E5EC);
        color: var(--neu-text-2, #334155);
        box-shadow: var(--neu-out-sm, 5px 5px 10px #B8C0CC, -5px -5px 10px #FFFFFF);
        font-family: 'Inter', system-ui, sans-serif;
        font-size: 0.8rem;
        line-height: 1.35;
        border-left: 4px solid var(--neu-accent, #2563EB);
        transition: opacity .25s ease;
      }
      .apikey-notice.is-warning { border-left-color: #D97706; }
      .apikey-notice.is-expired { border-left-color: #DC2626; }
      .apikey-notice .akn-icon { font-size: 1rem; line-height: 1.2; }
      .apikey-notice .akn-body { flex: 1; min-width: 0; }
      .apikey-notice .akn-title { font-weight: 600; color: var(--neu-text, #1E293B); display: block; margin-bottom: 2px; }
      .apikey-notice .akn-close {
        border: 0;
        background: transparent;
        color: inherit;
        font-size: 1rem;
        cursor: pointer;
        opacity: 0.6;
        line-height: 1;
        padding: 0 2px;
      }
      .apikey-notice .akn-close:hover { opacity: 1; }
      @media (max-width: 480px) {
        .apikey-notice { left: 10px; right: 10px; bottom: 10px; max-width: none; }
      }
    `;
    document.head.appendChild(style);
  }

  function showNotice() {
    const cfg = window.ESRI_CONFIG || {};
    const exp = parseDate(cfg.expiresAt);
    if (!exp) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));

    const expired = daysLeft < 0;
    const warning = !expired && daysLeft <= 30;

    // Ingat status tutup per-hari
    const dismissKey = 'apikeyNoticeDismissed_' + today.toISOString().slice(0, 10);
    try { if (localStorage.getItem(dismissKey)) return; } catch (e) {}

    injectStyles();

    const notice = document.createElement('div');
    notice.className = 'apikey-notice' + (expired ? ' is-expired' : (warning ? ' is-warning' : ''));
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');

    const icon = document.createElement('span');
    icon.className = 'akn-icon';
    icon.textContent = expired ? '\u26A0' : (warning ? '\u23F0' : '\u2139');

    const body = document.createElement('div');
    body.className = 'akn-body';

    const title = document.createElement('span');
    title.className = 'akn-title';
    title.textContent = expired
      ? 'API Key Esri kadaluarsa'
      : (warning ? 'API Key Esri mendekati kadaluarsa' : 'Masa aktif API Key Esri');

    const msg = document.createElement('span');
    const dateStr = exp.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    if (expired) {
      msg.textContent = 'Key kadaluarsa sejak ' + dateStr + '. Pencarian & reverse geocode bisa gagal. Perbarui di dashboard Esri.';
    } else if (warning) {
      msg.textContent = 'Key kadaluarsa ' + dateStr + ' (' + daysLeft + ' hari lagi). Segera perbarui di dashboard Esri.';
    } else {
      msg.textContent = 'Key aktif sampai ' + dateStr + ' (' + daysLeft + ' hari lagi).';
    }

    body.appendChild(title);
    body.appendChild(msg);

    const close = document.createElement('button');
    close.className = 'akn-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Tutup notifikasi');
    close.textContent = '\u00D7';
    close.onclick = () => {
      try { localStorage.setItem(dismissKey, '1'); } catch (e) {}
      notice.remove();
    };

    notice.appendChild(icon);
    notice.appendChild(body);
    notice.appendChild(close);
    document.body.appendChild(notice);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showNotice);
  } else {
    showNotice();
  }
})();
