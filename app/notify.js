// התראה למפתח (MAOR BELL) דרך ntfy: מכשיר חדש, התקנה למסך הבית, ושימוש (פעם ביום לכל מכשיר).
// נשלחים רק סוג המכשיר, השפה ומזהה אנונימי. אף פעם לא נתוני העדר.
// המכשירים של המפתח: פותחים פעם אחת את הקישור עם ?owner=1 (ו-?owner=0 כדי לבטל), ומאז הם לא שולחים כלום.
'use strict';

(() => {
  const TOPIC = 'mb-flock-e4aeae3d27ed25a1';      // ההרשמה באפליקציית ntfy: לערוץ הזה בדיוק
  const K = 'flock-notify';
  const get = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  const set = s => { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* חסום */ } };
  const day = () => new Date().toISOString().slice(0, 10);

  const st = get();
  const q = new URLSearchParams(location.search);
  if (q.has('owner')) {
    st.owner = q.get('owner') !== '0'; set(st);
    history.replaceState(null, '', location.pathname + location.hash);
  }
  if (st.owner) return;
  if (!/^https:/.test(location.protocol)) return;   // בדיקות במחשב לא שולחות

  if (!st.id) st.id = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad|Macintosh.*Mobile/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'מחשב';
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const lang = () => (document.documentElement.lang === 'ar' ? 'ערבית' : 'עברית');
  const info = (mode = true) => `מכשיר #${st.id} · ${device} · ${lang()}${!mode ? '' : standalone ? ' · מותקנת' : ' · בדפדפן'}`;

  function send(title, message, priority, tags, mark) {
    if (!navigator.onLine) return;
    // בלי כותרות מיוחדות: בקשה פשוטה שעוברת בכל דפדפן
    fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: TOPIC, title, message, priority, tags }) })
      .then(r => { if (r.ok) { Object.assign(st, mark); set(st); } })
      .catch(() => { /* ננסה בפתיחה הבאה */ });
  }

  set(st);
  // מכשיר חדש
  if (!st.newSent) {
    st.first = st.first || day(); set(st);
    send('🐑 משתמש חדש באפליקציית העדר', info(), 4, ['sheep'], { newSent: true, daySent: day() });
  } else if (st.daySent !== day()) {
    // שימוש: פעם ביום לכל מכשיר, בעדיפות נמוכה
    const days = Math.round((new Date(day()) - new Date(st.first || day())) / 864e5);
    send('אפליקציית העדר בשימוש', `${info()} · יום ${days + 1} מאז הפתיחה הראשונה`, 2, ['eyes'], { daySent: day() });
  }
  // התקנה למסך הבית: באנדרואיד יש אירוע; באייפון מזהים פתיחה ראשונה מהמסך הבית
  const installed = () => send('📲 אפליקציית העדר הותקנה במסך הבית', info(false), 4, ['iphone'], { installSent: true });
  addEventListener('appinstalled', () => { if (!st.installSent) installed(); });
  if (standalone && !st.installSent) installed();
})();
