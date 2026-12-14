// Small standalone status indicator for the shipped prebuilt UI. It does not modify React state.
(async () => {
  try {
    const res = await fetch('/api/v1/health'); if (!res.ok) return;
    const info = await res.json();
    if (info.mode !== 'live') return;
    const div = document.createElement('div');
    div.style.cssText = 'position:fixed;bottom:10px;right:12px;z-index:1000;background:#12263c;color:#e8f2ff;border:1px solid #426788;border-radius:7px;padding:8px 12px;font:12px system-ui';
    div.textContent = 'LIVE CONFIGURED · ' + info.embedding_model + ' · ' + info.storage + ' · ';
    const link = document.createElement('a'); link.href='/api/v1/system';link.target='_blank';link.rel='noopener';link.style.color='#a9d6ff';link.textContent='Service checks';div.append(link);
    if(info.auth==='basic') { const n=document.createElement('div');n.textContent='Server enforces login role; selector can only reduce authority.';div.append(n); }
    document.body.append(div);
  } catch (_) { /* Main application reports API errors. */ }
})();
