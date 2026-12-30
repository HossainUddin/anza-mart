/**
 * ANZA MART - Product Management & Order Memo System (Bangladesh, BDT)
 * Backend: Firebase Auth + Cloud Firestore. Theme: CSS variables (Settings > Theme).
 */
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, sendPasswordResetEmail,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  writeBatch, runTransaction, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyA5nrAdpvUR1lEzn_BgLjsENtY67yCfOiQ",
  authDomain: "anza-mart.firebaseapp.com",
  projectId: "anza-mart",
  storageBucket: "anza-mart.firebasestorage.app",
  messagingSenderId: "48465309910",
  appId: "1:48465309910:web:85a7f8b98d7c34729b5977"
};
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);

/* Default theme: colours from the AnZa Mart Facebook page. */
/* Creamy base, near-white warm card surface (clear separation), dark-brown
   text, teal primary actions, coral sparingly, gold as trim only. */
const DEFAULT_THEME = {
  background: '#F1E9D8', surface: '#FFFCF4', primary: '#2F7A6D', accent: '#E4574D',
  gold: '#C6A15B', text: '#3E2A1E', muted: '#6B5847', border: '#C9B696'
};
/* Pre-fix palette: stored themes still carrying these exact values are
   migrated role-by-role to the corrected defaults (custom hexes kept). */
const OLD_DEFAULT_THEME = {
  background: '#F3EFE6', surface: '#EFE6D6', text: '#4A3428',
  muted: '#7A6A5C', border: '#D8CFC0'
};
const THEME_ROLES = Object.keys(DEFAULT_THEME);

/* Light/dark mode (per-device, localStorage 'anza_mode').
   The Settings hex theme is the LIGHT palette. Dark mode overrides only
   background/surface/text/muted/border with a deep warm-brown palette and
   keeps primary/accent/gold from the hex theme, so brand colours survive. */
const DARK_OVERRIDES = {
  background: '#1A120C', surface: '#33261B', text: '#F7F0E1',
  muted: '#D8C6AC', border: '#5C4633'
};
/* In-memory mode is the source of truth once the page loads. Reading
   localStorage on every applyTheme() meant a failed setItem (storage
   full/blocked on the phone) silently reverted the toggle to the old
   stored mode — stuck dark. Persisting is now best-effort only. */
let currentMode = (() => {
  try { return localStorage.getItem('anza_mode') === 'dark' ? 'dark' : 'light'; }
  catch (e) { return document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'; }
})();
function getMode() { return currentMode; }
function setMode(mode) {
  currentMode = mode === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.mode = currentMode;
  try { localStorage.setItem('anza_mode', currentMode); } catch (e) {}
  return currentMode;
}
function syncModeButtons() {
  const dark = getMode() === 'dark';
  document.querySelectorAll('.mode-toggle-btn').forEach(btn => {
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.title = dark ? 'Light mode' : 'Dark mode';
    btn.setAttribute('aria-pressed', String(dark));
    const label = btn.querySelector('.mode-toggle-label');
    if (label) label.textContent = dark ? 'Light' : 'Dark';
  });
}

function normalizeHex(v) {
  if (!v) return null;
  let h = String(v).trim();
  if (!h.startsWith('#')) h = '#' + h;
  if (/^#[0-9a-fA-F]{3}$/.test(h)) h = '#' + h.slice(1).split('').map(c => c + c).join('');
  return /^#[0-9a-fA-F]{6}$/.test(h) ? h.toUpperCase() : null;
}
function hexToRgbTriplet(hex) {
  const h = normalizeHex(hex) || '#000000';
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ');
}
function applyTheme(theme) {
  const t = Object.assign({}, DEFAULT_THEME, theme || {});
  Object.keys(OLD_DEFAULT_THEME).forEach(role => {
    if (normalizeHex(t[role]) === OLD_DEFAULT_THEME[role]) t[role] = DEFAULT_THEME[role];
  });
  const root = document.documentElement;
  const dark = getMode() === 'dark';
  root.dataset.mode = dark ? 'dark' : 'light';
  THEME_ROLES.forEach(role => {
    const hex = (dark && DARK_OVERRIDES[role]) ? DARK_OVERRIDES[role]
      : (normalizeHex(t[role]) || DEFAULT_THEME[role]);
    root.style.setProperty(`--theme-${role}`, hex);
    root.style.setProperty(`--theme-${role}-rgb`, hexToRgbTriplet(hex));
  });
  return t;
}

(function () {
  'use strict';

  // Application State
  const AppState = {
    products: [],
    categories: [],
    memos: [],
    teamMembers: [],
    vendors: [],
    currentVendorFilter: 'all',
    settings: {
      theme: Object.assign({}, DEFAULT_THEME),
      shop_name: 'ANZA MART',
      shop_logo: '',
      shop_tagline: 'Luxury & Lifestyle Management',
      shop_phone: '+880 1822-222306',
      shop_address: 'Gulshan 2, Dhaka - 1212, Bangladesh',
      currency_symbol: '৳',
      delivery_inside_dhaka: '60',
      delivery_outside_dhaka: '130',
      memo_prefix: 'AM',
      invoice_footer_note: 'Thank you for your patronage with ANZA MART. Please check your items in front of the delivery courier.'
    },
    currentUser: null,
    activeTab: 'dashboard',
    currentCategoryFilter: 'all',
    memoLineItems: [],
    activeMemoDetails: null,
    backendStatus: 'checking', // 'connected', 'demo', 'error'
    searchQueries: {
      products: '',
      memos: ''
    }
  };

  /**
   * Centralized Branding Service & Configuration
   * Manages Website Name and Official Logo across the entire application
   */
  const Branding = {
    DEFAULT_NAME: 'ANZA MART',
    DEFAULT_LOGO: 'src/Image/Logo.png',

    getName() {
      return (AppState.settings && AppState.settings.shop_name && AppState.settings.shop_name.trim())
        ? AppState.settings.shop_name.trim()
        : this.DEFAULT_NAME;
    },

    getLogo() {
      return (AppState.settings && AppState.settings.shop_logo && AppState.settings.shop_logo.trim())
        ? AppState.settings.shop_logo.trim()
        : this.DEFAULT_LOGO;
    },

    hasCustomLogo() {
      return !!(AppState.settings && AppState.settings.shop_logo && AppState.settings.shop_logo.trim());
    },

    setName(newName) {
      if (!AppState.settings) AppState.settings = {};
      AppState.settings.shop_name = String(newName || '').trim() || this.DEFAULT_NAME;
    },

    setLogo(logoVal) {
      if (!AppState.settings) AppState.settings = {};
      AppState.settings.shop_logo = logoVal ? String(logoVal).trim() : '';
    },

    removeLogo() {
      if (!AppState.settings) AppState.settings = {};
      AppState.settings.shop_logo = '';
    },

    apply() {
      const name = this.getName();
      const logo = this.getLogo();
      const hasCustom = this.hasCustomLogo();

      // 1. Browser window title
      document.title = `${name} | Luxury Product & Order Memo Management`;

      // 2. Login Screen Branding
      const loginTitle = document.getElementById('loginBrandTitle');
      if (loginTitle) loginTitle.textContent = name;
      const loginLogo = document.getElementById('loginLogoImg');
      if (loginLogo) {
        loginLogo.src = logo;
        loginLogo.alt = name;
      }

      // 3. Header Branding
      const headerTitle = document.getElementById('headerBrandTitle');
      if (headerTitle) headerTitle.textContent = name;
      const headerLogo = document.getElementById('headerLogoImg');
      if (headerLogo) {
        headerLogo.src = logo;
        headerLogo.alt = name;
      }

      // 4. Update all declarative branding text and image elements
      document.querySelectorAll('[data-branding="name"]').forEach(el => {
        el.textContent = name;
      });
      document.querySelectorAll('[data-branding="logo"]').forEach(el => {
        if (el.tagName === 'IMG') {
          el.src = logo;
          el.alt = name;
        }
      });

      // 5. Keep Settings Form inputs synchronized
      const settingWebsiteName = document.getElementById('settingWebsiteName');
      if (settingWebsiteName && document.activeElement !== settingWebsiteName) {
        settingWebsiteName.value = name;
      }
      const settingShopName = document.getElementById('settingShopName');
      if (settingShopName && document.activeElement !== settingShopName) {
        settingShopName.value = name;
      }

      // 6. Keep Settings Logo Preview Box and Status Badge updated
      const previewImg = document.getElementById('settingLogoPreviewImg');
      if (previewImg && !AppState._pendingLogoData) {
        previewImg.src = logo;
      }
      const statusBadge = document.getElementById('logoStatusBadge');
      if (statusBadge && !AppState._pendingLogoData) {
        if (hasCustom) {
          statusBadge.textContent = 'Custom Logo Active';
          statusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
        } else {
          statusBadge.textContent = 'Default Logo';
          statusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-navy-700 text-slate-300 border border-navy-border';
        }
      }
      const logoUrlInput = document.getElementById('settingLogoUrlInput');
      if (logoUrlInput && document.activeElement !== logoUrlInput && !AppState._pendingLogoData) {
        logoUrlInput.value = (hasCustom && !AppState.settings.shop_logo.startsWith('data:')) ? AppState.settings.shop_logo : '';
      }
    }
  };

  /**
   * Safe Local Cache Helpers
   */
  const Storage = {
    load() {
      try {
        // Clear every legacy session/data key: auth now comes only from Firebase.
        ['anza_auth_user', 'ravo_auth_user', 'anza_products', 'ravo_products',
         'anza_categories', 'ravo_categories', 'anza_memos', 'ravo_memos',
         'anza_team', 'ravo_team'].forEach(k => {
          localStorage.removeItem(k); sessionStorage.removeItem(k);
        });
        const stored = localStorage.getItem('anza_settings');
        if (stored) {
          const parsed = JSON.parse(stored);
          Object.keys(AppState.settings).forEach(k => {
            if (parsed[k] !== undefined) AppState.settings[k] = parsed[k];
          });
        }
        const storedTheme = localStorage.getItem('anza_theme');
        if (storedTheme) {
          AppState.settings.theme = Object.assign({}, DEFAULT_THEME, JSON.parse(storedTheme));
        }
        if (AppState.settings.shop_name === 'RAVO HOUSE' || !AppState.settings.shop_name) AppState.settings.shop_name = 'ANZA MART';
        if (AppState.settings.memo_prefix === 'RH' || !AppState.settings.memo_prefix) AppState.settings.memo_prefix = 'AM';
        AppState.currentUser = null;
        AppState.products = []; AppState.categories = [];
        AppState.memos = []; AppState.teamMembers = []; AppState.vendors = [];
      } catch (e) { console.warn('Storage load error:', e); }
      applyTheme(AppState.settings.theme);
    },
    save() {
      try {
        const safe = Object.assign({}, AppState.settings);
        localStorage.setItem('anza_settings', JSON.stringify(safe));
        localStorage.setItem('anza_theme', JSON.stringify(AppState.settings.theme || DEFAULT_THEME));
      } catch (e) { console.warn('Storage save error:', e); }
    }
  };

  /* ---------------- Firestore data layer ----------------
     Collections: products, productCosts (admin-only), categories,
     memos (items embedded, no costs), memoFinancials (admin-only),
     users (doc id = Auth uid), settings/app. */
  const isAdmin = () => !!(AppState.currentUser && AppState.currentUser.role === 'admin');
  const newId = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const toIso = (v) => {
    if (!v) return new Date().toISOString();
    if (typeof v === 'string') return v;
    if (v.toDate) return v.toDate().toISOString();
    if (v.seconds) return new Date(v.seconds * 1000).toISOString();
    return String(v);
  };
  const num = (v) => Number(v) || 0;

  async function saveSettingsToCloud(partial) {
    const safe = Object.assign({}, partial || {});
    await setDoc(doc(db, 'settings', 'app'), safe, { merge: true });
  }

  async function loadAllData() {
    const admin = isAdmin();
    const jobs = [
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'memos')),
      getDoc(doc(db, 'settings', 'app'))
    ];
    if (admin) {
      jobs.push(getDocs(collection(db, 'productCosts')));
      jobs.push(getDocs(collection(db, 'memoFinancials')));
      jobs.push(getDocs(collection(db, 'users')));
      jobs.push(getDocs(collection(db, 'vendors')));
    }
    const [prodSnap, catSnap, memoSnap, settingsSnap, costSnap, finSnap, userSnap, vendorSnap] = await Promise.all(jobs);

    const costs = {};
    if (costSnap) costSnap.forEach(d => { costs[d.id] = d.data(); });
    AppState.products = prodSnap.docs.map(d => {
      const p = d.data(); const c = costs[d.id] || {};
      return {
        id: d.id, name: p.name || '', category: p.category || '', imageUrl: p.imageUrl || '',
        sellingPrice: num(p.sellingPrice), stock: num(p.stock), createdAt: toIso(p.createdAt),
        purchasePrice: admin ? num(c.purchasePrice) : 0,
        packagingCost: admin ? num(c.packagingCost) : 0,
        vendorId: admin ? (c.vendorId || '') : '',
        vendorName: admin ? (c.vendorName || '') : ''
      };
    }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    AppState.categories = catSnap.docs.map(d => {
      const c = d.data();
      return { id: d.id, name: c.name || '', description: c.description || '', createdAt: toIso(c.createdAt) };
    });

    const fins = {};
    if (finSnap) finSnap.forEach(d => { fins[d.id] = d.data(); });
    AppState.memos = memoSnap.docs.map(d => {
      const m = d.data(); const f = fins[d.id] || null;
      const itemCosts = (f && Array.isArray(f.itemCosts)) ? f.itemCosts : [];
      return {
        memoId: d.id, date: toIso(m.date), customerName: m.customerName || '',
        customerPhone: m.customerPhone || '', deliveryAddress: m.deliveryAddress || '',
        deliveryZone: m.deliveryZone || '', deliveryCharge: num(m.deliveryCharge),
        discount: num(m.discount), subtotal: num(m.subtotal), grandTotal: num(m.grandTotal),
        orderCost: admin && f ? num(f.orderCost) : 0,
        orderProfit: admin && f ? num(f.orderProfit) : 0,
        status: m.status || 'Pending', createdBy: m.createdBy || '',
        createdByUid: m.createdByUid || '',
        items: (Array.isArray(m.items) ? m.items : []).map((it, i) => ({
          productId: it.productId || '', productName: it.productName || '',
          unitPrice: num(it.unitPrice), quantity: num(it.quantity) || 1,
          totalPrice: num(it.totalPrice),
          unitCost: admin ? num(itemCosts[i] && itemCosts[i].unitCost) : 0
        }))
      };
    }).sort((a, b) => String(b.date).localeCompare(String(a.date)));

    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      Object.keys(AppState.settings).forEach(k => {
        if (data[k] !== undefined) AppState.settings[k] = data[k];
      });
      if (data.theme) AppState.settings.theme = Object.assign({}, DEFAULT_THEME, data.theme);
      applyTheme(AppState.settings.theme);
    }

    if (admin && userSnap) {
      AppState.teamMembers = userSnap.docs.map(d => {
        const u = d.data();
        return { id: d.id, name: u.name || '', email: u.email || '', role: u.role || 'staff',
                 status: u.status || 'active', createdAt: toIso(u.createdAt) };
      }).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    } else {
      AppState.teamMembers = [];
    }

    AppState.vendors = (admin && vendorSnap) ? vendorSnap.docs.map(d => {
      const v = d.data();
      return { id: d.id, name: v.name || '', phone: v.phone || '', note: v.note || '', createdAt: toIso(v.createdAt) };
    }).sort((a, b) => a.name.localeCompare(b.name)) : [];

    if (admin) await recomputeMissingFinancials(fins);
    Storage.save();
  }

  /* Staff-created memos have no memoFinancials doc. When an admin loads,
     recompute them from current product costs and save (admin-only). */
  async function recomputeMissingFinancials(existingFins) {
    const missing = AppState.memos.filter(m => !(existingFins && existingFins[m.memoId]));
    if (!missing.length) return;
    const costById = {};
    AppState.products.forEach(p => { costById[p.id] = num(p.purchasePrice) + num(p.packagingCost); });
    const batch = writeBatch(db);
    missing.forEach(m => {
      const itemCosts = m.items.map(it => ({ productId: it.productId, unitCost: num(costById[it.productId]) }));
      const orderCost = m.items.reduce((sum, it, i) => sum + itemCosts[i].unitCost * num(it.quantity), 0);
      const orderProfit = (num(m.subtotal) - num(m.discount)) - orderCost;
      batch.set(doc(db, 'memoFinancials', m.memoId),
        { orderCost, orderProfit, itemCosts, recomputedAt: serverTimestamp() });
      m.orderCost = orderCost; m.orderProfit = orderProfit;
      m.items.forEach((it, i) => { it.unitCost = itemCosts[i].unitCost; });
    });
    try { await batch.commit(); } catch (e) { console.warn('Financials recompute failed:', e); }
  }

  function setConnectionPill(state, label) {
    const pill = document.getElementById('connectionStatusPill');
    const text = document.getElementById('connectionStatusText');
    if (!pill || !text) return;
    const base = 'connection-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-navy-700 border transition-all cursor-pointer';
    const cls = state === 'connected' ? 'connected border-emerald-500/40 text-emerald-600'
      : state === 'error' ? 'disconnected border-rose-500/40 text-rose-500'
      : 'demo border-amber-500/40 text-amber-600';
    pill.className = `${base} ${cls}`;
    text.textContent = label;
    AppState.backendStatus = state;
  }

  /**
   * UI Notification Toast (Tailwind Styled)
   */
  function showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');

    let typeClasses = 'bg-navy-800/95 border-gold-border text-slate-100';
    let icon = 'ℹ️';
    if (type === 'success') {
      typeClasses = 'bg-navy-800/95 border-emerald-500/50 text-emerald-700';
      icon = '✨';
    } else if (type === 'error') {
      typeClasses = 'bg-navy-800/95 border-rose-500/50 text-rose-600';
      icon = '⚠️';
    } else if (type === 'warning') {
      typeClasses = 'bg-navy-800/95 border-amber-500/50 text-amber-700';
      icon = '🔔';
    }

    toast.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl text-sm font-medium border backdrop-blur-md transition-all duration-300 ${typeClasses}`;
    toast.innerHTML = `
      <span class="text-base select-none">${icon}</span>
      <div class="flex-1 leading-snug">${message}</div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  /**
   * Generate Unique Order Memo Number (Format: AM-YYMMDD-XXXX)
   */
  function generateMemoNumber() {
    const prefix = AppState.settings.memo_prefix || 'AM';
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const random = Math.floor(100000 + Math.random() * 900000);
    return `${prefix}-${yy}${mm}${dd}-${random}`;
  }

  /**
   * Currency Formatter
   */
  function formatMoney(amount) {
    const num = Number(amount) || 0;
    return `৳ ${num.toLocaleString('en-IN')}`;
  }

  /**
   * Format Date String
   */
  /* Bangladesh shop phone: always display with +880 country code.
     Accepts stored values like 1822222306, 01822222306, 8801822222306 or
     already-formatted +880 numbers; formats as +880 1822-222306. */
  function formatBdPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    let local = digits;
    if (local.startsWith('880')) local = local.slice(3);
    if (local.startsWith('0')) local = local.slice(1);
    if (local.length === 10 && local.startsWith('1')) {
      return `+880 ${local.slice(0, 4)}-${local.slice(4)}`;
    }
    return raw ? String(raw).trim() : '+880 1822-222306';
  }

  function formatDate(isoOrDateStr) {
    if (!isoOrDateStr) return 'N/A';
    try {
      const d = new Date(isoOrDateStr);
      if (isNaN(d.getTime())) return String(isoOrDateStr);
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch (e) {
      return String(isoOrDateStr);
    }
  }

  /**
   * Premium custom dropdown for filter selects marked data-custom-dropdown.
   * The native <select> stays in the DOM (hidden) so existing value/onchange
   * logic is untouched; the menu syncs from its options via MutationObserver.
   */
  function initCustomDropdowns() {
    document.querySelectorAll('select[data-custom-dropdown]').forEach((sel) => {
      if (sel.dataset.customReady) return;
      sel.dataset.customReady = '1';

      const wrap = document.createElement('div');
      wrap.className = 'custom-dropdown';
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add('custom-dropdown-native');
      sel.setAttribute('aria-hidden', 'true');
      sel.tabIndex = -1;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'custom-dropdown-btn';
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = '<span class="custom-dropdown-label"></span>' +
        '<span class="custom-dropdown-chevron" aria-hidden="true">' +
        '<svg fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24">' +
        '<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5"/></svg></span>';

      const menu = document.createElement('div');
      menu.className = 'custom-dropdown-menu';
      menu.setAttribute('role', 'listbox');
      menu.hidden = true;
      wrap.appendChild(btn);
      wrap.appendChild(menu);

      const label = btn.querySelector('.custom-dropdown-label');
      let activeIndex = -1;

      const optionEls = () => [...menu.querySelectorAll('.custom-dropdown-option')];

      function syncFromSelect() {
        const selected = sel.options[sel.selectedIndex];
        label.textContent = selected ? selected.textContent.trim() : '';
        menu.innerHTML = [...sel.options].map((o, i) => `
          <button type="button" role="option" data-index="${i}"
            aria-selected="${o.value === sel.value}"
            class="custom-dropdown-option ${o.value === sel.value ? 'is-selected' : ''}">
            <span>${o.textContent.trim().replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span>
            <svg class="custom-dropdown-check" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5"/></svg>
          </button>`).join('');
        optionEls().forEach((el) => {
          el.addEventListener('click', () => choose(Number(el.dataset.index)));
        });
      }

      function setActive(i) {
        const els = optionEls();
        activeIndex = Math.max(0, Math.min(i, els.length - 1));
        els.forEach((el, j) => el.classList.toggle('is-active', j === activeIndex));
        if (els[activeIndex]) els[activeIndex].scrollIntoView({ block: 'nearest' });
      }

      /* Clamp the popup inside the viewport (12px margins): it is wider
         than a narrow trigger (e.g. All Statuses on mobile), and plain
         right:0 pushed its left edge off-screen. */
      function positionMenu() {
        const margin = 12;
        const vw = document.documentElement.clientWidth;
        const btnRect = btn.getBoundingClientRect();
        const wrapRect = wrap.getBoundingClientRect();
        const width = Math.min(Math.max(btnRect.width, 200), vw - margin * 2);
        const left = Math.max(margin, Math.min(btnRect.left, vw - margin - width));
        menu.style.width = width + 'px';
        menu.style.maxWidth = 'calc(100vw - 24px)';
        menu.style.left = (left - wrapRect.left) + 'px';
        menu.style.right = 'auto';
      }
      function open() {
        document.querySelectorAll('.custom-dropdown-menu:not([hidden])').forEach((m) => {
          if (m !== menu) { m.hidden = true; }
        });
        syncFromSelect();
        menu.hidden = false;
        positionMenu();
        btn.setAttribute('aria-expanded', 'true');
        wrap.classList.add('is-open');
        setActive(Math.max(0, sel.selectedIndex));
      }
      function close(refocus) {
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        wrap.classList.remove('is-open');
        if (refocus) btn.focus();
      }
      function choose(i) {
        const opt = sel.options[i];
        if (!opt) return;
        const changed = sel.value !== opt.value;
        sel.value = opt.value;
        syncFromSelect();
        close(true);
        if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
      }

      btn.addEventListener('click', () => (menu.hidden ? open() : close(false)));
      btn.addEventListener('keydown', (e) => {
        if (menu.hidden && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
          e.preventDefault(); open();
        }
      });
      wrap.addEventListener('keydown', (e) => {
        if (menu.hidden) return;
        if (e.key === 'Escape') { e.preventDefault(); close(true); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIndex + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIndex - 1); }
        else if (e.key === 'Enter' || e.key === ' ') {
          if (document.activeElement === btn || optionEls().includes(document.activeElement)) {
            e.preventDefault(); choose(activeIndex);
          }
        } else if (e.key === 'Tab') { close(false); }
      });
      document.addEventListener('click', (e) => {
        if (!menu.hidden && !wrap.contains(e.target)) close(false);
      });
      window.addEventListener('resize', () => { if (!menu.hidden) positionMenu(); });

      new MutationObserver(syncFromSelect).observe(sel, { childList: true });
      sel.addEventListener('change', syncFromSelect);
      syncFromSelect();
    });
  }

  /**
   * Core Application Controller
   */
  window.App = {
    init() {
      if (this._initialized) return;
      this._initialized = true;
      Storage.load();
      syncModeButtons();
      Branding.apply();
      this.bindEvents();
      initCustomDropdowns();
      this.populateSettingsForm();
      this.populateThemeForm();
      this.showLoginScreen();
      setConnectionPill('checking', 'Connecting to Firebase...');

      onAuthStateChanged(auth, async (user) => {
        if (!user) {
          AppState.currentUser = null;
          AppState.products = []; AppState.categories = [];
          AppState.memos = []; AppState.teamMembers = [];
          this.showLoginScreen();
          setConnectionPill('checking', 'Firebase Ready');
          return;
        }
        try {
          const snap = await getDoc(doc(db, 'users', user.uid));
          if (!snap.exists()) {
            showToast('Your account has no team profile yet. Ask the admin to add you in the Team section.', 'error', 6000);
            await signOut(auth);
            return;
          }
          const profile = snap.data();
          if (profile.status !== 'active') {
            showToast('Your account is deactivated. Please contact the admin.', 'error', 6000);
            await signOut(auth);
            return;
          }
          AppState.currentUser = {
            id: user.uid, uid: user.uid,
            name: profile.name || user.email, email: profile.email || user.email,
            role: profile.role === 'admin' ? 'admin' : 'staff', status: profile.status
          };
          await loadAllData();
          setConnectionPill('connected', 'Firebase Connected');
          this.hideLoginScreen();
          this.updateUserInterfaceForRole();
          this.renderAll();
          this.initMemoForm();
          this.populateSettingsForm();
          this.populateThemeForm();
          Branding.apply();
        } catch (err) {
          console.error('Auth/data load failed:', err);
          setConnectionPill('error', 'Firebase Error');
          showToast(`Could not load data: ${err.message}`, 'error', 6000);
        }
      });
    },

    showLoginScreen() {
      const loginView = document.getElementById('loginScreenView');
      const appContainer = document.getElementById('appMainContainer');
      if (loginView) {
        loginView.style.display = 'flex';
        loginView.classList.remove('hidden');
      }
      if (appContainer) {
        appContainer.style.display = 'none';
        appContainer.classList.add('hidden');
        appContainer.classList.remove('flex');
      }
    },

    hideLoginScreen() {
      const loginView = document.getElementById('loginScreenView');
      const appContainer = document.getElementById('appMainContainer');
      if (loginView) {
        loginView.style.display = 'none';
        loginView.classList.add('hidden');
      }
      if (appContainer) {
        appContainer.style.display = 'flex';
        appContainer.classList.remove('hidden');
        appContainer.classList.add('flex');
      }
    },

    bindEvents() {
      // Global ESC key to close open modals & search dropdowns
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          document.querySelectorAll('.modal-overlay.open').forEach(modal => {
            modal.classList.remove('open');
          });
          const searchResults = document.getElementById('memoProductSearchResults');
          if (searchResults) searchResults.classList.add('hidden');
        }
      });

      // Click outside to close memo product search dropdown
      document.addEventListener('click', (e) => {
        const searchInput = document.getElementById('memoProductSearchInput');
        const searchResults = document.getElementById('memoProductSearchResults');
        if (searchResults && !searchResults.classList.contains('hidden')) {
          if (!searchInput?.contains(e.target) && !searchResults?.contains(e.target)) {
            searchResults.classList.add('hidden');
          }
        }
      });

      this.setupPhoneInputValidation();
    },

    /**
     * Bangladesh Mobile Number Validation & Formatting Helpers
     */
    validateBangladeshiPhone(phone) {
      const cleaned = String(phone || '').trim();
      if (!cleaned) {
        return { isValid: false, message: 'Please enter the customer phone number.' };
      }
      if (cleaned.length < 11) {
        return { isValid: false, message: `Phone number contains only ${cleaned.length} digits. A valid Bangladesh mobile number must contain exactly 11 digits.` };
      }
      if (cleaned.length > 11) {
        return { isValid: false, message: 'Phone number must not exceed 11 digits.' };
      }
      if (!cleaned.startsWith('01')) {
        return { isValid: false, message: 'Invalid mobile number. Bangladesh mobile numbers must start with 01 (e.g. 017XXXXXXXX).' };
      }
      if (!/^01[0-9]{9}$/.test(cleaned)) {
        return { isValid: false, message: 'Please enter a valid 11-digit Bangladesh mobile number starting with 01.' };
      }
      return { isValid: true, message: '' };
    },

    showPhoneError(message) {
      const phoneInput = document.getElementById('memoCustomerPhone');
      const errorEl = document.getElementById('memoCustomerPhoneError');
      const errorText = document.getElementById('memoCustomerPhoneErrorText');

      if (phoneInput) {
        phoneInput.setCustomValidity(message || 'Invalid phone number');
        phoneInput.classList.add('border-rose-500/80', 'focus:border-rose-500');
        phoneInput.classList.remove('focus:border-gold-500');
      }
      if (errorEl && errorText) {
        errorText.textContent = message;
        errorEl.classList.remove('hidden');
      }
    },

    clearPhoneError() {
      const phoneInput = document.getElementById('memoCustomerPhone');
      const errorEl = document.getElementById('memoCustomerPhoneError');
      const errorText = document.getElementById('memoCustomerPhoneErrorText');

      if (phoneInput) {
        phoneInput.setCustomValidity('');
        phoneInput.classList.remove('border-rose-500/80', 'focus:border-rose-500');
        phoneInput.classList.add('focus:border-gold-500');
      }
      if (errorEl) {
        errorEl.classList.add('hidden');
      }
      if (errorText) {
        errorText.textContent = '';
      }
    },

    setupPhoneInputValidation() {
      const phoneInput = document.getElementById('memoCustomerPhone');
      if (!phoneInput || phoneInput._bdPhoneBound) return;
      phoneInput._bdPhoneBound = true;

      phoneInput.setAttribute('maxlength', '11');
      phoneInput.setAttribute('minlength', '11');
      phoneInput.setAttribute('pattern', '^01[0-9]{9}$');
      phoneInput.setAttribute('inputmode', 'numeric');

      const cleanPhone = (val) => {
        let cleaned = String(val || '').replace(/\D/g, '');
        if (cleaned.startsWith('8801') && cleaned.length >= 13) {
          cleaned = '0' + cleaned.slice(3);
        }
        return cleaned.slice(0, 11);
      };

      // Keydown: restrict to digits and max 11 digits, preserving shortcuts & nav keys
      phoneInput.addEventListener('keydown', (e) => {
        if (
          e.ctrlKey || e.metaKey || e.altKey ||
          [
            'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight',
            'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Home', 'End'
          ].includes(e.key)
        ) {
          return;
        }

        if (!/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          return;
        }

        const selStart = phoneInput.selectionStart;
        const selEnd = phoneInput.selectionEnd;
        if (selStart === selEnd && phoneInput.value.length >= 11) {
          e.preventDefault();
        }
      });

      // Paste: handle pasting into middle, replacing selection, sanitizing and limiting to 11 digits
      phoneInput.addEventListener('paste', (e) => {
        e.preventDefault();
        const rawPaste = (e.clipboardData || window.clipboardData)?.getData('text') || '';
        if (!rawPaste) return;

        let cleanedPaste = rawPaste.replace(/\D/g, '');
        if (cleanedPaste.startsWith('8801') && cleanedPaste.length >= 13) {
          cleanedPaste = '0' + cleanedPaste.slice(3);
        }
        cleanedPaste = cleanedPaste.slice(0, 11);

        const currentVal = phoneInput.value || '';
        const start = phoneInput.selectionStart !== null ? phoneInput.selectionStart : currentVal.length;
        const end = phoneInput.selectionEnd !== null ? phoneInput.selectionEnd : currentVal.length;

        const before = currentVal.slice(0, start);
        const after = currentVal.slice(end);

        const combined = (before + cleanedPaste + after).slice(0, 11);
        phoneInput.value = combined;

        const newCursor = Math.min(start + cleanedPaste.length, combined.length);
        phoneInput.setSelectionRange(newCursor, newCursor);

        phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
      });

      // Input: sanitize non-digits, limit length, update validation state
      phoneInput.addEventListener('input', () => {
        const currentVal = phoneInput.value;
        const cleaned = cleanPhone(currentVal);

        if (currentVal !== cleaned) {
          const start = phoneInput.selectionStart;
          phoneInput.value = cleaned;
          if (start !== null) {
            const removedBefore = (currentVal.slice(0, start).match(/\D/g) || []).length;
            const newCursor = Math.max(0, Math.min(start - removedBefore, cleaned.length));
            phoneInput.setSelectionRange(newCursor, newCursor);
          }
        }

        const val = phoneInput.value;
        if (!val) {
          this.clearPhoneError();
          phoneInput.setCustomValidity('');
        } else if (val.length === 11) {
          if (/^01[0-9]{9}$/.test(val)) {
            this.clearPhoneError();
          } else {
            this.showPhoneError('Bangladesh mobile numbers must start with 01 (e.g. 017XXXXXXXX).');
          }
        } else if (val.length >= 2 && !val.startsWith('01')) {
          this.showPhoneError('Bangladesh mobile numbers must start with 01.');
        } else {
          this.clearPhoneError();
        }
      });

      // Blur: display validation status when focus leaves input
      phoneInput.addEventListener('blur', () => {
        const val = phoneInput.value.trim();
        if (!val) {
          this.clearPhoneError();
          return;
        }

        const res = this.validateBangladeshiPhone(val);
        if (!res.isValid) {
          this.showPhoneError(res.message);
        } else {
          this.clearPhoneError();
        }
      });
    },

    async checkBackendConnection() {
      if (!AppState.currentUser) { setConnectionPill('checking', 'Firebase Ready'); return; }
      setConnectionPill('connected', 'Firebase Connected');
    },

    async syncFromCloud(silent = false) {
      if (!AppState.currentUser) return;
      if (!silent) showToast('Syncing data from Firebase...', 'info', 2000);
      try {
        await loadAllData();
        setConnectionPill('connected', 'Firebase Connected');
        this.renderAll();
        this.populateSettingsForm();
        this.populateThemeForm();
        Branding.apply();
        if (!silent) showToast('Data synchronized with Firebase.', 'success');
      } catch (err) {
        setConnectionPill('error', 'Firebase Error');
        if (!silent) showToast(`Sync failed: ${err.message}`, 'error', 4500);
      }
    },

    /**
     * Switch Navigation Tab
     */
    navigateTo(tabName) {
      AppState.activeTab = tabName;

      // Update Nav Buttons
      document.querySelectorAll('.nav-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
      });
      const moreTabs = ['categories', 'vendors', 'team', 'settings'];
      document.querySelectorAll('[data-bottom-tab]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.bottomTab === tabName ||
          (btn.dataset.bottomTab === 'more' && moreTabs.includes(tabName)));
      });
      this.closeMoreSheet();

      // Update Panes
      document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
      });

      const activePane = document.getElementById(`pane-${tabName}`);
      if (activePane) activePane.classList.add('active');

      if (tabName === 'dashboard') this.renderDashboard();
      if (tabName === 'products') this.renderProducts();
      if (tabName === 'createMemo') this.renderMemoCreationOptions();
      if (tabName === 'memos') this.renderMemos();
      if (tabName === 'categories') this.renderCategories();
      if (tabName === 'vendors') this.renderVendors();
      if (tabName === 'team') this.renderTeam();
      if (tabName === 'settings') this.populateSettingsForm();

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    toggleMoreSheet() {
      const sheet = document.getElementById('moreSheet');
      if (sheet) sheet.hidden = !sheet.hidden;
    },
    closeMoreSheet() {
      const sheet = document.getElementById('moreSheet');
      if (sheet) sheet.hidden = true;
    },

    /**
     * Role-Based Access Control Adjustments
     */
    updateUserInterfaceForRole() {
      const user = AppState.currentUser;
      if (!user) return;
      const isAdmin = user.role === 'admin';

      const nameEl = document.getElementById('userNameDisplay');
      const roleEl = document.getElementById('userRoleDisplay');
      const avatarEl = document.getElementById('userAvatarChar');
      const authBtnText = document.getElementById('authBtnText');

      if (nameEl) nameEl.textContent = user.name;
      if (roleEl) roleEl.textContent = isAdmin ? 'Administrator' : 'Sales Staff';
      if (avatarEl) avatarEl.textContent = user.name.charAt(0).toUpperCase();
      if (authBtnText) authBtnText.textContent = 'Logout';

      const teamTab = document.getElementById('teamNavTab');
      if (teamTab) teamTab.style.display = isAdmin ? 'block' : 'none';

      const settingsTab = document.getElementById('settingsNavTab');
      if (settingsTab) settingsTab.style.display = isAdmin ? 'block' : 'none';

      const categoriesTab = document.getElementById('categoriesNavTab');
      if (categoriesTab) categoriesTab.style.display = isAdmin ? 'block' : 'none';

      const vendorsTab = document.getElementById('vendorsNavTab');
      if (vendorsTab) vendorsTab.style.display = isAdmin ? 'block' : 'none';

      const profitCard = document.getElementById('kpiProfitCard');
      if (profitCard) profitCard.style.display = isAdmin ? 'block' : 'none';

      const memoProfitPanel = document.getElementById('summaryProfitPanel');
      if (memoProfitPanel) memoProfitPanel.style.display = isAdmin ? 'flex' : 'none';

      document.querySelectorAll('.admin-only').forEach(el => {
        el.style.display = isAdmin ? '' : 'none';
      });

      if (!isAdmin && ['team', 'settings', 'categories', 'vendors'].includes(AppState.activeTab)) {
        this.navigateTo('dashboard');
      }
    },

    /**
     * Re-render all views
     */
    renderAll() {
      this.renderDashboard();
      this.renderProducts();
      this.renderCategories();
      this.renderVendors();
      this.renderMemos();
      this.renderTeam();
      this.renderMemoCreationOptions();
    },

    /**
     * Helper for status badge HTML (Tailwind Styled)
     */
    getStatusBadgeHtml(status) {
      const s = (status || 'Pending').toLowerCase();
      if (s === 'delivered') {
        return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">${status}</span>`;
      }
      if (s === 'shipped') {
        return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">${status}</span>`;
      }
      if (s === 'confirmed') {
        return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gold-dim text-gold-300 border border-gold-border">${status}</span>`;
      }
      if (s === 'cancelled') {
        return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">${status}</span>`;
      }
      return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">${status}</span>`;
    },

    /**
     * Render Dashboard
     */
    renderDashboard() {
      const welcomeEl = document.getElementById('dashWelcomeText');
      if (welcomeEl) {
        const name = (AppState.currentUser && AppState.currentUser.name) || 'Admin';
        const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        welcomeEl.textContent = `Welcome back, ${name} — ${today}`;
      }
      const totalProducts = AppState.products.length;
      const totalMemos = AppState.memos.length;
      const deliveredCount = AppState.memos.filter(m => m.status === 'Delivered').length;
      const totalSales = AppState.memos.reduce((sum, m) => sum + (Number(m.grandTotal) || 0), 0);
      const totalProfit = AppState.memos.reduce((sum, m) => sum + (Number(m.orderProfit) || 0), 0);
      const avgOrder = totalMemos > 0 ? Math.round(totalSales / totalMemos) : 0;
      const profitMargin = totalSales > 0 ? ((totalProfit / totalSales) * 100).toFixed(1) : '0.0';

      const prodEl = document.getElementById('kpiTotalProducts');
      const catCountEl = document.getElementById('kpiCategoriesCount');
      const memosEl = document.getElementById('kpiTotalMemos');
      const delEl = document.getElementById('kpiDeliveredMemos');
      const salesEl = document.getElementById('kpiTotalSales');
      const avgEl = document.getElementById('kpiAvgOrderVal');
      const profitEl = document.getElementById('kpiTotalProfit');
      const marginEl = document.getElementById('kpiProfitMargin');

      if (prodEl) prodEl.textContent = totalProducts;
      if (catCountEl) catCountEl.textContent = `Across ${AppState.categories.length} categories`;
      if (memosEl) memosEl.textContent = totalMemos;
      if (delEl) delEl.textContent = `${deliveredCount} delivered`;
      if (salesEl) salesEl.textContent = formatMoney(totalSales);
      if (avgEl) avgEl.textContent = `Avg order: ${formatMoney(avgOrder)}`;
      if (profitEl) profitEl.textContent = formatMoney(totalProfit);
      if (marginEl) marginEl.textContent = `Margin: ${profitMargin}%`;

      // Render Recent 5 Memos
      const recentBody = document.getElementById('dashboardRecentMemosBody');
      if (!recentBody) return;

      const recentMemos = [...AppState.memos].slice(0, 5);
      if (recentMemos.length === 0) {
        recentBody.innerHTML = `<tr><td colspan="8" class="text-center text-slate-500 py-8">No orders recorded yet. Click "New Order Memo" to create one.</td></tr>`;
        return;
      }

      recentBody.innerHTML = recentMemos.map(m => `
        <tr class="hover:bg-navy-700/40 transition-colors">
          <td data-label="Memo" class="py-3 px-4 font-mono font-bold text-gold-300">${m.memoId}</td>
          <td data-label="Date" class="py-3 px-4 text-slate-400 text-xs">${formatDate(m.date)}</td>
          <td data-label="Customer" class="py-3 px-4 font-medium text-slate-100">${this.escapeHtml(m.customerName)}</td>
          <td data-label="Phone" class="py-3 px-4 text-slate-400 text-xs">${this.escapeHtml(m.customerPhone || 'N/A')}</td>
          <td data-label="Zone" class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gold-dim text-gold-300 border border-gold-border/60">${m.deliveryZone}</span></td>
          <td data-label="Total" class="py-3 px-4 font-bold text-gold-400">${formatMoney(m.grandTotal)}</td>
          <td data-label="Status" class="py-3 px-4">${this.getStatusBadgeHtml(m.status)}</td>
          <td data-label="Action" class="memo-card-actions py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
            <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-navy-700 hover:bg-navy-600 text-slate-200 border border-navy-border transition-all cursor-pointer" onclick="App.viewMemoDetails('${m.memoId}')">View</button>
            <button class="btn-copy inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-gold-dim hover:bg-gold-500 text-gold-200 hover:text-navy-950 border border-gold-border hover:border-gold-500 transition-all cursor-pointer" onclick="App.copyMemoById('${m.memoId}')" title="Copy customer memo text">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              Copy
            </button>
            <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-transparent hover:bg-gold-dim text-gold-500 hover:text-gold-200 border border-gold-border hover:border-gold-500 transition-all cursor-pointer" onclick="App.printMemoById('${m.memoId}')">Print</button>
          </td>
        </tr>
      `).join('');
    },

    /**
     * Render Products Grid
     */
    renderProducts() {
      const container = document.getElementById('productsGridContainer');
      const pillsContainer = document.getElementById('productCategoryPills');
      if (!container) return;

      if (pillsContainer) {
        const uniqueCats = ['all', ...AppState.categories.map(c => c.name)];
        pillsContainer.innerHTML = uniqueCats.map(cat => `
          <button class="cat-pill px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border ${AppState.currentCategoryFilter === cat ? 'bg-gold-500 text-navy-950 font-bold border-gold-300 shadow-gold-sm' : 'bg-navy-700 text-slate-400 border-navy-border hover:text-gold-200 hover:border-gold-border'}" 
                  onclick="App.filterProductsByCategory('${cat}')">
            ${cat === 'all' ? 'All Products' : cat}
          </button>
        `).join('');
      }

      const isAdminUser = AppState.currentUser && AppState.currentUser.role === 'admin';
      this.populateVendorFilter();
      const query = (AppState.searchQueries.products || '').toLowerCase().trim();
      const filtered = AppState.products.filter(p => {
        const matchesCategory = AppState.currentCategoryFilter === 'all' || p.category === AppState.currentCategoryFilter;
        const matchesVendor = !isAdminUser || AppState.currentVendorFilter === 'all' ||
          (AppState.currentVendorFilter === '__none' ? !p.vendorId : p.vendorId === AppState.currentVendorFilter);
        const matchesSearch = !query || 
          p.name.toLowerCase().includes(query) || 
          (p.category && p.category.toLowerCase().includes(query)) ||
          p.id.toLowerCase().includes(query);
        return matchesCategory && matchesVendor && matchesSearch;
      });

      if (filtered.length === 0) {
        container.innerHTML = `
          <div class="col-span-full text-center py-12 px-4 bg-navy-800 border border-dashed border-navy-border rounded-xl">
            <p class="text-base font-semibold text-gold-100 mb-1">No products found matching your search</p>
            <p class="text-xs text-slate-400 mb-4">Try clearing your search query or add a new luxury product.</p>
            <button class="inline-flex items-center gap-1.5 font-semibold px-3.5 py-2 rounded-lg text-xs bg-gradient-to-r from-gold-500 to-gold-700 hover:from-gold-600 hover:to-gold-500 text-navy-950 shadow-gold-sm transition-all cursor-pointer" onclick="App.openAddProductModal()">+ Add New Product</button>
          </div>
        `;
        return;
      }

      const isAdmin = AppState.currentUser && AppState.currentUser.role === 'admin';

      container.innerHTML = filtered.map(p => {
        const purchase = Number(p.purchasePrice) || 0;
        const packaging = Number(p.packagingCost) || 0;
        const selling = Number(p.sellingPrice) || 0;
        const totalCost = purchase + packaging;
        const unitProfit = selling - totalCost;
        const marginPct = selling > 0 ? ((unitProfit / selling) * 100).toFixed(1) : 0;

        let stockClass = 'is-in';
        let stockLabel = `Stock: ${p.stock} pcs`;
        if (p.stock <= 0) {
          stockClass = 'is-out';
          stockLabel = 'Out of Stock';
        } else if (p.stock <= 5) {
          stockClass = 'is-low';
          stockLabel = `Low Stock: ${p.stock} pcs`;
        }
        const profitClass = unitProfit >= 0 ? 'is-profit' : 'is-loss';

        return `
          <div class="product-card bg-navy-700 border border-gold-cardBorder hover:border-gold-500 rounded-xl overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-gold-glow shadow-card group" data-id="${p.id}">
            <div class="relative w-full pt-[75%] bg-navy-850 overflow-hidden">
              <span class="cat-badge absolute bottom-3 left-3 z-10">${this.escapeHtml(p.category)}</span>
              <span class="stock-badge ${stockClass} absolute top-3 right-3 z-10"><span class="stock-dot"></span>${stockLabel}</span>
              ${p.imageUrl ? `
                <button type="button" class="copy-image-btn absolute top-3 left-3 z-10" onclick="App.copyProductImage('${p.id}', this)" title="Copy product image to clipboard (PC only)" aria-label="Copy product image">
                  <svg class="copy-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path stroke-linecap="round" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <svg class="copy-check-icon" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5"/></svg>
                  <span class="copy-label">Copy Image</span>
                </button>
              ` : ''}
              ${p.imageUrl ? `
                <img src="${this.escapeHtml(p.imageUrl)}" alt="${this.escapeHtml(p.name)}" class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="absolute inset-0 w-full h-full hidden flex-col items-center justify-center text-slate-500 bg-navy-800 text-xs font-serif tracking-widest text-gold-400">
                  ${this.escapeHtml(Branding.getName())}
                </div>
              ` : `
                <div class="absolute inset-0 w-full h-full flex flex-col items-center justify-center text-slate-500 bg-navy-800 text-xs font-serif tracking-widest text-gold-400">
                  ${this.escapeHtml(Branding.getName())}
                </div>
              `}
            </div>

            <div class="p-4 sm:p-5 flex flex-col flex-1 justify-between">
              <div>
                <h3 class="product-name font-bold text-slate-100 line-clamp-2 mb-3" title="${this.escapeHtml(p.name)}">${this.escapeHtml(p.name)}</h3>

                <div class="price-box">
                  ${isAdmin ? `
                    <div class="price-row">
                      <span>Purchase:</span>
                      <span class="price-val">${formatMoney(purchase)}</span>
                    </div>
                    <div class="price-row">
                      <span>Packaging:</span>
                      <span class="price-val">${formatMoney(packaging)}</span>
                    </div>
                    <div class="price-row vendor-row">
                      <span>Vendor:</span>
                      <span class="price-val vendor-name">${this.escapeHtml(p.vendorName || '—')}</span>
                    </div>
                  ` : ''}
                  <div class="price-row price-row-main ${isAdmin ? 'has-divider' : ''}">
                    <span>Selling<span class="selling-price-word"> Price</span>:</span>
                    <span class="selling-price">${formatMoney(selling)}</span>
                  </div>
                  <div class="price-row">
                    <span>Stock:</span>
                    <span class="stock-inline ${stockClass}">${stockLabel.replace('Stock: ','').replace('Low Stock: ','')}</span>
                  </div>
                </div>

                ${isAdmin ? `
                  <div class="profit-strip ${profitClass}">
                    <span class="profit-label">Profit / unit</span>
                    <span class="profit-amount">${formatMoney(unitProfit)}</span>
                    <span class="profit-pct">${marginPct}%<span class="profit-word"> profit</span></span>
                  </div>
                ` : ''}
              </div>

              <div class="product-card-footer flex items-center gap-2 pt-2 border-t border-navy-border/40">
                ${isAdmin ? `
                  <button class="card-edit-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-navy-600 hover:bg-navy-500 text-slate-200 border border-navy-border transition-all cursor-pointer" onclick="App.openEditProductModal('${p.id}')">
                    Edit
                  </button>
                ` : ''}
                <button class="card-add-btn flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-gradient-to-r from-gold-500 to-gold-700 hover:from-gold-600 hover:to-gold-500 text-navy-950 shadow-gold-sm transition-all cursor-pointer text-center" onclick="App.quickAddProductToMemo('${p.id}')">
                  + <span class="add-memo-long">Add to&nbsp;</span>Memo
                </button>
                ${isAdmin ? `
                  <button class="card-delete-btn p-1.5 rounded-lg text-xs font-bold text-rose-400 hover:bg-rose-500/20 border border-rose-500/30 transition-all cursor-pointer" onclick="App.deleteProduct('${p.id}')" title="Delete product" aria-label="Delete product">
                    &times;
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');
    },

    // PC-only: copy the actual product image to the clipboard (paste into
    // Messenger/Facebook etc.). Converts to PNG because browsers only accept
    // image/png in ClipboardItem. If the image host blocks reading (CORS),
    // fall back to copying the image URL as text.
    async copyProductImage(productId, btn) {
      const product = AppState.products.find(p => p.id === productId);
      const url = product && product.imageUrl;
      if (!url) { showToast('This product has no image to copy.', 'warning'); return; }

      const label = btn ? btn.querySelector('.copy-label') : null;
      const originalLabel = label ? label.textContent : '';
      if (btn) btn.disabled = true;
      if (label) label.textContent = 'Copying…';

      const toPngBlob = async () => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (blob.type === 'image/png') return blob;
        let source;
        try {
          source = await createImageBitmap(blob);
        } catch (e) {
          // createImageBitmap cannot decode some formats (e.g. SVG);
          // an <img> on the fetched blob can, without tainting the canvas.
          const objectUrl = URL.createObjectURL(blob);
          try {
            source = await new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = objectUrl;
            });
          } finally {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = source.naturalWidth || source.width;
        canvas.height = source.naturalHeight || source.height;
        canvas.getContext('2d').drawImage(source, 0, 0);
        if (source.close) source.close();
        return await new Promise((resolve, reject) =>
          canvas.toBlob(b => (b ? resolve(b) : reject(new Error('PNG conversion failed'))), 'image/png'));
      };

      try {
        if (!navigator.clipboard || !window.ClipboardItem) throw new Error('Clipboard image copy not supported');
        // Pass a promise so the write stays tied to this click while the
        // image downloads/converts (Chrome keeps the user activation).
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPngBlob() })]);
        } catch (err) {
          // Some browsers reject a promise value; retry with the resolved blob.
          if (err && err.name === 'TypeError') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toPngBlob() })]);
          } else {
            throw err;
          }
        }
        showToast('Image copied', 'success');
        if (btn) btn.classList.add('is-copied');
        if (label) label.textContent = 'Copied';
      } catch (err) {
        // Likely CORS (image host does not allow reading) — copy the link instead.
        try {
          await navigator.clipboard.writeText(url);
          if (btn) btn.classList.add('is-copied');
          if (label) label.textContent = 'Link Copied';
          showToast('Could not copy the image directly (blocked by the image host) — image link copied instead.', 'warning', 5000);
        } catch (e2) {
          showToast('Could not copy image or link. Please right-click the image and choose Copy image.', 'error', 5000);
        }
      } finally {
        if (btn) btn.disabled = false;
        setTimeout(() => {
          if (label) label.textContent = originalLabel;
          if (btn) btn.classList.remove('is-copied');
        }, 1600);
      }
    },

    filterProductsByCategory(cat) {
      AppState.currentCategoryFilter = cat;
      this.renderProducts();
    },

    filterProductsByVendor(vendorId) {
      AppState.currentVendorFilter = vendorId;
      this.renderProducts();
    },

    populateVendorFilter() {
      const sel = document.getElementById('productVendorFilter');
      if (!sel) return;
      const cur = AppState.currentVendorFilter || 'all';
      sel.innerHTML = '<option value="all">All Vendors</option>' +
        AppState.vendors.map(v => `<option value="${this.escapeHtml(v.id)}">${this.escapeHtml(v.name)}</option>`).join('') +
        '<option value="__none">No Vendor</option>';
      sel.value = [...sel.options].some(o => o.value === cur) ? cur : 'all';
      AppState.currentVendorFilter = sel.value;
    },

    populateVendorSelect(selectedId) {
      const sel = document.getElementById('prodFormVendor');
      if (!sel) return;
      sel.innerHTML = '<option value="">— No vendor —</option>' +
        AppState.vendors.map(v => `<option value="${this.escapeHtml(v.id)}">${this.escapeHtml(v.name)}</option>`).join('') +
        '<option value="__new__">+ Add new vendor…</option>';
      sel.value = selectedId || '';
      this.handleProdVendorChange(sel.value);
    },

    handleProdVendorChange(val) {
      const box = document.getElementById('prodNewVendorFields');
      if (box) box.classList.toggle('hidden', val !== '__new__');
    },

    renderVendors() {
      const container = document.getElementById('vendorsGridContainer');
      if (!container) return;
      if (!AppState.vendors.length) {
        container.innerHTML = `<div class="col-span-full text-center py-12 px-4 bg-navy-800 border border-dashed border-navy-border rounded-xl">
          <p class="text-base font-semibold text-gold-100 mb-1">No vendors yet</p>
          <p class="text-xs text-slate-400 mb-4">Add the suppliers you buy products from, then pick a vendor on each product.</p>
          <button class="inline-flex items-center gap-1.5 font-semibold px-3.5 py-2 rounded-lg text-xs bg-gradient-to-r from-gold-500 to-gold-700 text-navy-950 cursor-pointer" onclick="App.openVendorModal()">+ Add Vendor</button></div>`;
        return;
      }
      container.innerHTML = AppState.vendors.map(v => {
        const count = AppState.products.filter(p => p.vendorId === v.id).length;
        return `<div class="category-card vendor-card bg-navy-700 border border-gold-cardBorder rounded-xl p-5 shadow-card flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-navy-border">
              <span class="font-serif font-bold text-gold-200 text-base">${this.escapeHtml(v.name)}</span>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gold-dim text-gold-400 border border-gold-border whitespace-nowrap">${count} Products</span>
            </div>
            ${v.phone ? `<p class="text-sm text-slate-300 mb-1">📞 <a class="vendor-phone" href="tel:${this.escapeHtml(v.phone)}">${this.escapeHtml(v.phone)}</a></p>` : ''}
            ${v.note ? `<p class="text-xs text-slate-400 leading-relaxed">${this.escapeHtml(v.note)}</p>` : ''}
          </div>
          <div class="flex justify-end gap-2 pt-4 mt-4 border-t border-navy-border/40">
            <button class="px-3 py-1 rounded-lg text-xs font-semibold bg-navy-600 hover:bg-navy-500 text-slate-200 border border-navy-border cursor-pointer" onclick="App.openVendorModal('${v.id}')">Edit</button>
            <button class="px-3 py-1 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 cursor-pointer" onclick="App.deleteVendor('${v.id}')">Delete</button>
          </div>
        </div>`;
      }).join('');
    },

    openVendorModal(id) {
      const v = id ? AppState.vendors.find(x => x.id === id) : null;
      document.getElementById('vendorModalTitle').textContent = v ? 'Edit Vendor' : 'Add Vendor';
      document.getElementById('vendorFormId').value = v ? v.id : '';
      document.getElementById('vendorFormName').value = v ? v.name : '';
      document.getElementById('vendorFormPhone').value = v ? (v.phone || '') : '';
      document.getElementById('vendorFormNote').value = v ? (v.note || '') : '';
      document.getElementById('vendorModal').classList.add('open');
    },

    closeVendorModal() {
      document.getElementById('vendorModal').classList.remove('open');
    },

    async saveVendor() {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const id = document.getElementById('vendorFormId').value;
      const name = document.getElementById('vendorFormName').value.trim();
      const phone = document.getElementById('vendorFormPhone').value.trim();
      const note = document.getElementById('vendorFormNote').value.trim();
      if (!name) { showToast('Please enter the vendor name.', 'warning'); return; }
      const existing = id ? AppState.vendors.find(v => v.id === id) : null;
      const vendor = { id: id || newId('VEND'), name, phone, note, createdAt: existing ? existing.createdAt : new Date().toISOString() };
      try {
        await setDoc(doc(db, 'vendors', vendor.id), vendor, { merge: true });
        // Keep the denormalized vendorName on products in sync after a rename.
        if (existing && existing.name !== name) {
          const affected = AppState.products.filter(p => p.vendorId === vendor.id);
          if (affected.length) {
            const batch = writeBatch(db);
            affected.forEach(p => batch.set(doc(db, 'productCosts', p.id), { vendorName: name }, { merge: true }));
            await batch.commit();
            affected.forEach(p => { p.vendorName = name; });
          }
        }
      } catch (err) { showToast(`Save failed: ${err.message}`, 'error', 5000); return; }
      if (existing) Object.assign(existing, vendor); else AppState.vendors.push(vendor);
      AppState.vendors.sort((a, b) => a.name.localeCompare(b.name));
      this.closeVendorModal();
      this.renderVendors();
      this.renderProducts();
      showToast(`Vendor "${name}" saved.`, 'success');
    },

    async deleteVendor(id) {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const v = AppState.vendors.find(x => x.id === id);
      if (!v) return;
      const count = AppState.products.filter(p => p.vendorId === id).length;
      if (count > 0) {
        alert(`Cannot delete vendor "${v.name}" because ${count} product(s) still use it. Change those products to another vendor first.`);
        return;
      }
      if (!confirm(`Delete vendor "${v.name}"?`)) return;
      try { await deleteDoc(doc(db, 'vendors', id)); }
      catch (err) { showToast(`Failed to delete: ${err.message}`, 'error', 5000); return; }
      AppState.vendors = AppState.vendors.filter(x => x.id !== id);
      if (AppState.currentVendorFilter === id) AppState.currentVendorFilter = 'all';
      this.renderVendors();
      this.renderProducts();
      showToast('Vendor removed.', 'info');
    },

    handleProductSearch() {
      const input = document.getElementById('productSearchInput');
      AppState.searchQueries.products = input ? input.value : '';
      clearTimeout(this._prodSearchTimer);
      this._prodSearchTimer = setTimeout(() => this.renderProducts(), 150);
    },

    openAddProductModal() {
      document.getElementById('productModalTitle').textContent = 'Add New Product';
      document.getElementById('prodFormId').value = '';
      document.getElementById('prodFormName').value = '';
      document.getElementById('prodFormStock').value = '25';
      document.getElementById('prodFormImageUrl').value = '';
      document.getElementById('prodFormPurchasePrice').value = '';
      document.getElementById('prodFormPackagingCost').value = '';
      document.getElementById('prodFormSellingPrice').value = '';

      this.populateCategorySelect('prodFormCategory');
      this.populateVendorSelect('');
      document.getElementById('prodNewVendorName').value = '';
      document.getElementById('prodNewVendorPhone').value = '';
      this.previewProductImage();
      this.recalculateProductModalProfit();

      document.getElementById('productModal').classList.add('open');
    },

    openEditProductModal(id) {
      const prod = AppState.products.find(p => p.id === id);
      if (!prod) return;

      document.getElementById('productModalTitle').textContent = 'Edit Product';
      document.getElementById('prodFormId').value = prod.id;
      document.getElementById('prodFormName').value = prod.name;
      document.getElementById('prodFormStock').value = prod.stock;
      document.getElementById('prodFormImageUrl').value = prod.imageUrl || '';
      document.getElementById('prodFormPurchasePrice').value = prod.purchasePrice || 0;
      document.getElementById('prodFormPackagingCost').value = prod.packagingCost || 0;
      document.getElementById('prodFormSellingPrice').value = prod.sellingPrice || 0;

      this.populateCategorySelect('prodFormCategory', prod.category);
      this.populateVendorSelect(prod.vendorId || '');
      this.previewProductImage();
      this.recalculateProductModalProfit();

      document.getElementById('productModal').classList.add('open');
    },

    closeProductModal() {
      document.getElementById('productModal').classList.remove('open');
    },

    populateCategorySelect(selectId, selectedVal) {
      const select = document.getElementById(selectId);
      if (!select) return;

      select.innerHTML = AppState.categories.map(c => `
        <option value="${this.escapeHtml(c.name)}" ${selectedVal === c.name ? 'selected' : ''}>
          ${this.escapeHtml(c.name)}
        </option>
      `).join('');
    },

    previewProductImage() {
      const urlInput = document.getElementById('prodFormImageUrl');
      const previewImg = document.getElementById('prodImagePreview');
      const placeholder = document.getElementById('prodImagePlaceholder');

      const url = urlInput ? urlInput.value.trim() : '';
      if (url && previewImg && placeholder) {
        previewImg.src = url;
        previewImg.classList.remove('hidden');
        placeholder.classList.add('hidden');
        placeholder.classList.remove('flex');
        previewImg.onerror = () => {
          previewImg.classList.add('hidden');
          placeholder.classList.remove('hidden');
          placeholder.classList.add('flex');
        };
      } else if (previewImg && placeholder) {
        previewImg.src = '';
        previewImg.classList.add('hidden');
        placeholder.classList.remove('hidden');
        placeholder.classList.add('flex');
      }
    },

    recalculateProductModalProfit() {
      const purchase = Number(document.getElementById('prodFormPurchasePrice')?.value) || 0;
      const packaging = Number(document.getElementById('prodFormPackagingCost')?.value) || 0;
      const selling = Number(document.getElementById('prodFormSellingPrice')?.value) || 0;

      const totalCost = purchase + packaging;
      const profit = selling - totalCost;
      const margin = selling > 0 ? ((profit / selling) * 100).toFixed(1) : '0.0';

      const profitEl = document.getElementById('prodModalProfitDisplay');
      const marginEl = document.getElementById('prodModalMarginDisplay');

      if (profitEl) profitEl.textContent = formatMoney(profit);
      if (marginEl) marginEl.textContent = `${margin}%`;
    },

    async saveProduct() {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required.', 'error');
        return;
      }

      const id = document.getElementById('prodFormId').value;
      const name = document.getElementById('prodFormName').value.trim();
      const category = document.getElementById('prodFormCategory').value;
      const stock = Number(document.getElementById('prodFormStock').value) || 0;
      const imageUrl = document.getElementById('prodFormImageUrl').value.trim();
      const purchasePrice = Number(document.getElementById('prodFormPurchasePrice').value) || 0;
      const packagingCost = Number(document.getElementById('prodFormPackagingCost').value) || 0;
      const sellingPrice = Number(document.getElementById('prodFormSellingPrice').value) || 0;

      if (!name) {
        showToast('Please enter the product name.', 'warning');
        return;
      }
      if (sellingPrice <= 0) {
        showToast('Please enter a valid selling price.', 'warning');
        return;
      }

      // Vendor (admin-only, stored in productCosts)
      let vendorId = document.getElementById('prodFormVendor').value || '';
      let vendorName = '';
      if (vendorId === '__new__') {
        const nvName = document.getElementById('prodNewVendorName').value.trim();
        const nvPhone = document.getElementById('prodNewVendorPhone').value.trim();
        if (!nvName) { showToast('Please enter the new vendor name.', 'warning'); return; }
        const nv = { id: newId('VEND'), name: nvName, phone: nvPhone, note: '', createdAt: new Date().toISOString() };
        try { await setDoc(doc(db, 'vendors', nv.id), nv); }
        catch (err) { showToast(`Vendor save failed: ${err.message}`, 'error', 5000); return; }
        AppState.vendors.push(nv);
        AppState.vendors.sort((a, b) => a.name.localeCompare(b.name));
        vendorId = nv.id; vendorName = nv.name;
      } else if (vendorId) {
        const v = AppState.vendors.find(x => x.id === vendorId);
        vendorName = v ? v.name : '';
        if (!v) vendorId = '';
      }

      const productPayload = {
        id: id || newId('PROD'),
        vendorId,
        vendorName,
        name,
        category,
        stock,
        imageUrl,
        purchasePrice,
        packagingCost,
        sellingPrice,
        createdAt: new Date().toISOString()
      };

      const isUpdate = Boolean(id);
      if (isUpdate) {
        const existing = AppState.products.find(p => p.id === id);
        if (existing && existing.createdAt) productPayload.createdAt = existing.createdAt;
      }
      try {
        const batch = writeBatch(db);
        const { purchasePrice: pp, packagingCost: pc, vendorId: vid, vendorName: vname, ...publicProduct } = productPayload;
        batch.set(doc(db, 'products', productPayload.id), publicProduct, { merge: true });
        batch.set(doc(db, 'productCosts', productPayload.id),
          { purchasePrice: pp, packagingCost: pc, vendorId: vid, vendorName: vname }, { merge: true });
        await batch.commit();
      } catch (err) {
        showToast(`Save failed: ${err.message}. Changes not saved.`, 'error', 5000);
        return;
      }

      if (isUpdate) {
        const index = AppState.products.findIndex(p => p.id === id);
        if (index !== -1) AppState.products[index] = productPayload;
      } else {
        AppState.products.unshift(productPayload);
      }

      Storage.save();
      this.closeProductModal();
      this.renderProducts();
      this.renderVendors();
      this.renderDashboard();
      this.renderMemoCreationOptions();
      showToast(`Product "${name}" successfully saved.`, 'success');
    },

    async deleteProduct(id) {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required.', 'error');
        return;
      }

      const prod = AppState.products.find(p => p.id === id);
      if (!prod) return;

      if (!confirm(`Delete this product?\n\n"${prod.name}"`)) {
        return;
      }
      if (!confirm(`Are you sure? This cannot be undone.\n\n"${prod.name}" will be permanently deleted.`)) {
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'products', id));
        batch.delete(doc(db, 'productCosts', id));
        await batch.commit();
      } catch (err) {
        showToast(`Delete failed: ${err.message}`, 'error', 5000);
        return;
      }

      AppState.products = AppState.products.filter(p => p.id !== id);
      Storage.save();
      this.renderProducts();
      this.renderDashboard();
      this.renderMemoCreationOptions();
      showToast(`Product removed.`, 'info');
    },

    /**
     * Categories Management
     */
    renderCategories() {
      const container = document.getElementById('categoriesGridContainer');
      if (!container) return;

      const isAdmin = AppState.currentUser && AppState.currentUser.role === 'admin';

      container.innerHTML = AppState.categories.map(c => {
        const productCount = AppState.products.filter(p => p.category === c.name).length;
        return `
          <div class="category-card bg-navy-700 border border-gold-cardBorder hover:border-gold-500 rounded-xl p-5 shadow-card hover:shadow-gold-glow transition-all duration-300 flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between pb-3 mb-3 border-b border-navy-border">
                <span class="font-serif font-bold text-gold-200 text-base">${this.escapeHtml(c.name)}</span>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gold-dim text-gold-400 border border-gold-border">${productCount} Products</span>
              </div>
              <p class="text-xs text-slate-400 leading-relaxed">${this.escapeHtml(c.description || 'No description provided')}</p>
            </div>
            ${isAdmin ? `
              <div class="flex justify-end pt-4 mt-4 border-t border-navy-border/40">
                <button class="px-3 py-1 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 transition-all cursor-pointer" onclick="App.deleteCategory('${c.id}')">
                  Delete Category
                </button>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    },

    openCategoryModal() {
      document.getElementById('catFormName').value = '';
      document.getElementById('catFormDesc').value = '';
      document.getElementById('categoryModal').classList.add('open');
    },

    closeCategoryModal() {
      document.getElementById('categoryModal').classList.remove('open');
    },

    async saveCategory() {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required.', 'error');
        return;
      }

      const name = document.getElementById('catFormName').value.trim();
      const description = document.getElementById('catFormDesc').value.trim();

      if (!name) {
        showToast('Please enter category name.', 'warning');
        return;
      }

      const newCat = {
        id: newId('CAT'),
        name,
        description,
        createdAt: new Date().toISOString()
      };

      try {
        await setDoc(doc(db, 'categories', newCat.id), newCat);
      } catch (err) {
        showToast(`Save failed: ${err.message}`, 'error', 5000);
        return;
      }

      AppState.categories.push(newCat);
      Storage.save();
      this.closeCategoryModal();
      this.renderCategories();
      this.renderProducts();
      showToast(`Category "${name}" added.`, 'success');
    },

    async deleteCategory(id) {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required.', 'error');
        return;
      }

      const cat = AppState.categories.find(c => c.id === id);
      if (!cat) return;

      const hasProducts = AppState.products.some(p => p.category === cat.name);
      if (hasProducts) {
        alert(`Cannot delete category "${cat.name}" because it still contains active products. Reassign or delete products first.`);
        return;
      }

      if (!confirm(`Delete category "${cat.name}"?`)) return;

      try {
        await deleteDoc(doc(db, 'categories', id));
      } catch (err) {
        showToast(`Failed to delete: ${err.message}`, 'error', 5000);
        return;
      }

      AppState.categories = AppState.categories.filter(c => c.id !== id);
      Storage.save();
      this.renderCategories();
      this.renderProducts();
      showToast(`Category removed.`, 'info');
    },

    /**
     * ORDER MEMO CREATION (POS Desk)
     */
    initMemoForm() {
      this.resetMemoForm();
    },

    resetMemoForm() {
      const newMemoId = generateMemoNumber();
      const memoIdDisplay = document.getElementById('generatedMemoIdDisplay');
      if (memoIdDisplay) memoIdDisplay.textContent = newMemoId;

      const nameInput = document.getElementById('memoCustomerName');
      const phoneInput = document.getElementById('memoCustomerPhone');
      const addrInput = document.getElementById('memoCustomerAddress');
      const discInput = document.getElementById('memoDiscountInput');

      if (nameInput) nameInput.value = '';
      if (phoneInput) {
        phoneInput.value = '';
        phoneInput.setCustomValidity('');
      }
      this.clearPhoneError();
      if (addrInput) addrInput.value = '';
      if (discInput) discInput.value = '0';

      this.handleZoneChange('inside');

      AppState.memoLineItems = [];
      this.clearMemoProductSearch();

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    renderMemoCreationOptions() {
      const insideRate = AppState.settings.delivery_inside_dhaka || '60';
      const outsideRate = AppState.settings.delivery_outside_dhaka || '130';

      const insidePriceLabel = document.getElementById('zoneInsideLabelPrice');
      const outsidePriceLabel = document.getElementById('zoneOutsideLabelPrice');

      if (insidePriceLabel) insidePriceLabel.textContent = `৳ ${insideRate}`;
      if (outsidePriceLabel) outsidePriceLabel.textContent = `৳ ${outsideRate}`;

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    handleZoneChange(zone) {
      const insideCard = document.getElementById('zoneInsideDhakaCard');
      const outsideCard = document.getElementById('zoneOutsideDhakaCard');

      if (zone === 'inside') {
        if (insideCard) insideCard.classList.add('selected');
        if (outsideCard) outsideCard.classList.remove('selected');
      } else {
        if (insideCard) insideCard.classList.remove('selected');
        if (outsideCard) outsideCard.classList.add('selected');
      }

      this.recalculateMemoTotals();
    },

    addMemoItemRow() {
      const searchInput = document.getElementById('memoProductSearchInput');
      if (searchInput) {
        searchInput.focus();
        searchInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        this.handleMemoProductSearch(searchInput.value || '');
      }
    },

    handleMemoProductSearch(query) {
      const q = (query || '').toLowerCase().trim();
      const clearBtn = document.getElementById('memoProductSearchClearBtn');
      const resultsEl = document.getElementById('memoProductSearchResults');
      if (!resultsEl) return;

      if (clearBtn) {
        clearBtn.classList.toggle('hidden', !query);
      }

      if (AppState.products.length === 0) {
        resultsEl.innerHTML = `
          <div class="p-4 text-center text-xs text-slate-400">
            No products in catalog. Please add products first.
          </div>
        `;
        resultsEl.classList.remove('hidden');
        return;
      }

      const matches = AppState.products.filter(p => {
        if (!q) return true;
        const nameMatch = (p.name || '').toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        const skuMatch = (p.sku || '').toLowerCase().includes(q);
        return nameMatch || catMatch || skuMatch;
      });

      if (matches.length === 0) {
        resultsEl.innerHTML = `
          <div class="p-4 text-center text-xs text-slate-400">
            No products found matching &ldquo;<span class="text-gold-300 font-medium">${this.escapeHtml(query)}</span>&rdquo;.
          </div>
        `;
        resultsEl.classList.remove('hidden');
        return;
      }

      this.memoProductSearchSelectedIndex = 0;

      const headerHtml = `
        <div class="px-3 py-1.5 bg-navy-850 border-b border-navy-border/60 flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <span>Catalog Products (${matches.length})</span>
          <span class="text-[10px] text-gold-400/80">Press Enter or click to add</span>
        </div>
      `;

      const listHtml = matches.map((p, idx) => `
        <div class="memo-search-item p-2.5 sm:p-3 hover:bg-navy-700 cursor-pointer flex items-center justify-between gap-3 transition-colors ${idx === 0 ? 'bg-navy-700' : ''}"
             data-index="${idx}"
             data-id="${p.id}"
             onclick="App.addProductToMemoFromSearch('${p.id}')">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-xs sm:text-sm text-slate-100 truncate">${this.escapeHtml(p.name)}</span>
              ${p.category ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-navy-900 text-gold-300 border border-gold-border/30 whitespace-nowrap">${this.escapeHtml(p.category)}</span>` : ''}
            </div>
            <div class="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
              <span>Stock: <strong class="${(p.stock || 0) <= 5 ? 'text-amber-400' : 'text-slate-300'}">${p.stock || 0} units</strong></span>
              ${p.sku ? `<span>SKU: ${this.escapeHtml(p.sku)}</span>` : ''}
            </div>
          </div>
          <div class="text-right flex items-center gap-2.5">
            <span class="font-bold text-xs sm:text-sm text-gold-400 whitespace-nowrap">${formatMoney(p.sellingPrice)}</span>
            <button type="button" class="px-2.5 py-1 rounded-md text-xs font-semibold bg-gold-dim hover:bg-gold-500 text-gold-200 hover:text-navy-950 border border-gold-border hover:border-gold-500 transition-all cursor-pointer whitespace-nowrap">
              + Add
            </button>
          </div>
        </div>
      `).join('');

      resultsEl.innerHTML = headerHtml + listHtml;
      resultsEl.classList.remove('hidden');
    },

    handleMemoProductSearchKeydown(event) {
      const resultsEl = document.getElementById('memoProductSearchResults');
      if (!resultsEl || resultsEl.classList.contains('hidden')) {
        if (event.key === 'ArrowDown' || event.key === 'Enter') {
          this.handleMemoProductSearch(event.target.value || '');
        }
        return;
      }

      const items = resultsEl.querySelectorAll('.memo-search-item');
      if (items.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.memoProductSearchSelectedIndex = Math.min((this.memoProductSearchSelectedIndex ?? -1) + 1, items.length - 1);
        this.updateMemoSearchSelection(items);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.memoProductSearchSelectedIndex = Math.max((this.memoProductSearchSelectedIndex ?? 1) - 1, 0);
        this.updateMemoSearchSelection(items);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const selectedIdx = this.memoProductSearchSelectedIndex ?? 0;
        const targetItem = items[selectedIdx] || items[0];
        if (targetItem && targetItem.dataset.id) {
          this.addProductToMemoFromSearch(targetItem.dataset.id);
        }
      } else if (event.key === 'Escape') {
        this.clearMemoProductSearch();
      }
    },

    updateMemoSearchSelection(items) {
      items.forEach((item, idx) => {
        const isSelected = idx === this.memoProductSearchSelectedIndex;
        if (isSelected) {
          item.classList.add('bg-navy-700');
          item.scrollIntoView({ block: 'nearest' });
        } else {
          item.classList.remove('bg-navy-700');
        }
      });
    },

    addProductToMemoFromSearch(productId) {
      const prod = AppState.products.find(p => p.id === productId);
      if (!prod) return;

      const existing = AppState.memoLineItems.find(it => it.productId === productId);
      if (existing) {
        existing.quantity += 1;
        existing.totalPrice = existing.quantity * existing.unitPrice;
        showToast(`Increased quantity for "${prod.name}" to ${existing.quantity}`, 'info');
      } else {
        AppState.memoLineItems.push({
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.sellingPrice,
          quantity: 1,
          totalPrice: prod.sellingPrice,
          unitCost: (prod.purchasePrice || 0) + (prod.packagingCost || 0)
        });
        showToast(`Added "${prod.name}" to memo`, 'success');
      }

      this.clearMemoProductSearch();
      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    clearMemoProductSearch() {
      const input = document.getElementById('memoProductSearchInput');
      const clearBtn = document.getElementById('memoProductSearchClearBtn');
      const resultsEl = document.getElementById('memoProductSearchResults');
      if (input) input.value = '';
      if (clearBtn) clearBtn.classList.add('hidden');
      if (resultsEl) {
        resultsEl.innerHTML = '';
        resultsEl.classList.add('hidden');
      }
      this.memoProductSearchSelectedIndex = 0;
    },

    quickAddProductToMemo(productId) {
      const prod = AppState.products.find(p => p.id === productId);
      if (!prod) return;

      const existing = AppState.memoLineItems.find(it => it.productId === productId);
      if (existing) {
        existing.quantity += 1;
        existing.totalPrice = existing.quantity * existing.unitPrice;
      } else {
        AppState.memoLineItems.push({
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.sellingPrice,
          quantity: 1,
          totalPrice: prod.sellingPrice,
          unitCost: (prod.purchasePrice || 0) + (prod.packagingCost || 0)
        });
      }

      this.navigateTo('createMemo');
      this.renderMemoItemRows();
      this.recalculateMemoTotals();
      showToast(`Added "${prod.name}" to Order Memo.`, 'info');
    },

    renderMemoItemRows() {
      const body = document.getElementById('memoItemsTableBody');
      const countIndicator = document.getElementById('memoItemsCountIndicator');
      if (!body) return;

      const validItems = AppState.memoLineItems.filter(it => it.productId);
      const totalQty = validItems.reduce((acc, it) => acc + it.quantity, 0);

      if (countIndicator) {
        if (validItems.length === 0) {
          countIndicator.textContent = '0 Products (0 units)';
        } else {
          countIndicator.textContent = `${validItems.length} Product${validItems.length > 1 ? 's' : ''} (${totalQty} unit${totalQty > 1 ? 's' : ''})`;
        }
      }

      if (AppState.memoLineItems.length === 0) {
        body.innerHTML = `
          <tr>
            <td colspan="5" class="text-center py-8 px-4">
              <div class="flex flex-col items-center justify-center gap-2">
                <div class="w-10 h-10 rounded-full bg-navy-700/80 border border-gold-border/30 flex items-center justify-center text-gold-400 shadow-sm">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                </div>
                <p class="text-xs text-slate-200 font-semibold">No products added yet</p>
                <p class="text-[11px] text-slate-400">Search products in the search bar above to add to this memo</p>
              </div>
            </td>
          </tr>
        `;
        return;
      }

      body.innerHTML = AppState.memoLineItems.map((item, idx) => {
        const prod = AppState.products.find(p => p.id === item.productId);
        return `
        <tr data-index="${idx}" class="hover:bg-navy-700/30 transition-colors">
          <td class="py-2.5 px-3">
            <div class="flex flex-col">
              <span class="font-semibold text-xs sm:text-sm text-slate-100">${this.escapeHtml(item.productName || 'Product')}</span>
              ${prod && (prod.category || prod.sku) ? `
                <div class="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                  ${prod.category ? `<span class="text-gold-400/90">${this.escapeHtml(prod.category)}</span>` : ''}
                  ${prod.sku ? `<span>SKU: ${this.escapeHtml(prod.sku)}</span>` : ''}
                </div>
              ` : ''}
            </div>
          </td>
          <td class="py-2.5 px-3">
            <input type="number" 
                   class="w-full bg-navy-800 border border-navy-border focus:border-gold-500 rounded px-2 py-1.5 text-xs text-slate-100 focus:outline-none" 
                   value="${item.unitPrice}" 
                   placeholder="0"
                   min="0" 
                   oninput="App.handleItemPriceChange(${idx}, this.value)">
          </td>
          <td class="py-2.5 px-3">
            <div class="flex items-center justify-center gap-1">
              <button type="button" class="w-6 h-6 rounded bg-navy-700 hover:bg-navy-600 text-slate-200 border border-navy-border flex items-center justify-center text-xs font-bold cursor-pointer" onclick="App.adjustItemQty(${idx}, -1)">&minus;</button>
              <input type="number" data-no-stepper="1" class="w-10 bg-navy-800 border border-navy-border rounded px-1 py-0.5 text-center text-xs text-slate-100 font-bold" value="${item.quantity}" min="1" onchange="App.setItemQty(${idx}, this.value)">
              <button type="button" class="w-6 h-6 rounded bg-navy-700 hover:bg-navy-600 text-slate-200 border border-navy-border flex items-center justify-center text-xs font-bold cursor-pointer" onclick="App.adjustItemQty(${idx}, 1)">&plus;</button>
            </div>
          </td>
          <td class="py-2.5 px-3 text-right font-bold text-gold-300">
            ${formatMoney(item.totalPrice)}
          </td>
          <td class="py-2.5 px-2 text-center">
            <button type="button" class="text-rose-400 hover:text-rose-200 text-base font-bold cursor-pointer transition-colors" onclick="App.removeMemoItemRow(${idx})" title="Remove item">
              &times;
            </button>
          </td>
        </tr>
      `;
      }).join('');
    },

    handleItemProductChange(index, newProductId) {
      if (!AppState.memoLineItems[index]) return;

      if (!newProductId) {
        const item = AppState.memoLineItems[index];
        item.productId = '';
        item.productName = '';
        item.unitPrice = 0;
        item.totalPrice = 0;
        item.unitCost = 0;
        this.renderMemoItemRows();
        this.recalculateMemoTotals();
        return;
      }

      const prod = AppState.products.find(p => p.id === newProductId);
      if (!prod) return;

      const item = AppState.memoLineItems[index];
      item.productId = prod.id;
      item.productName = prod.name;
      item.unitPrice = prod.sellingPrice;
      item.totalPrice = item.quantity * prod.sellingPrice;
      item.unitCost = (prod.purchasePrice || 0) + (prod.packagingCost || 0);

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    handleItemPriceChange(index, newPrice) {
      if (!AppState.memoLineItems[index]) return;
      const price = Math.max(0, Number(newPrice) || 0);
      const item = AppState.memoLineItems[index];
      item.unitPrice = price;
      item.totalPrice = item.quantity * price;

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    adjustItemQty(index, delta) {
      if (!AppState.memoLineItems[index]) return;
      const item = AppState.memoLineItems[index];
      const newQty = Math.max(1, item.quantity + delta);
      item.quantity = newQty;
      item.totalPrice = newQty * item.unitPrice;

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    setItemQty(index, val) {
      if (!AppState.memoLineItems[index]) return;
      const item = AppState.memoLineItems[index];
      const qty = Math.max(1, parseInt(val, 10) || 1);
      item.quantity = qty;
      item.totalPrice = qty * item.unitPrice;

      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    removeMemoItemRow(index) {
      AppState.memoLineItems.splice(index, 1);
      this.renderMemoItemRows();
      this.recalculateMemoTotals();
    },

    recalculateMemoTotals() {
      let subtotal = 0;
      let totalCost = 0;

      const validItems = AppState.memoLineItems.filter(it => it.productId);

      validItems.forEach(it => {
        subtotal += (Number(it.totalPrice) || 0);
        totalCost += ((Number(it.unitCost) || 0) * (Number(it.quantity) || 1));
      });

      const isInsideDhaka = document.querySelector('input[name="deliveryZone"]:checked')?.value === 'inside';
      let deliveryCharge = isInsideDhaka 
        ? Number(AppState.settings.delivery_inside_dhaka || 60)
        : Number(AppState.settings.delivery_outside_dhaka || 130);

      const discountInput = document.getElementById('memoDiscountInput');
      const discount = Math.max(0, Number(discountInput ? discountInput.value : 0) || 0);
      const grandTotal = validItems.length > 0 
        ? Math.max(0, (subtotal + deliveryCharge) - discount) 
        : 0;
      const netProfit = validItems.length > 0 
        ? (subtotal - discount) - totalCost 
        : 0;

      const subtotalDisplay = document.getElementById('summarySubtotalDisplay');
      const deliveryDisplay = document.getElementById('summaryDeliveryDisplay');
      const grandTotalDisplay = document.getElementById('summaryGrandTotalDisplay');
      const totalCostDisplay = document.getElementById('summaryTotalCostDisplay');
      const netProfitDisplay = document.getElementById('summaryNetProfitDisplay');

      if (subtotalDisplay) subtotalDisplay.textContent = formatMoney(subtotal);
      if (deliveryDisplay) deliveryDisplay.textContent = formatMoney(validItems.length > 0 ? deliveryCharge : 0);
      if (grandTotalDisplay) grandTotalDisplay.textContent = formatMoney(grandTotal);
      const stickyTotal = document.getElementById('memoStickyTotalDisplay');
      if (stickyTotal) stickyTotal.textContent = formatMoney(grandTotal);
      if (totalCostDisplay) totalCostDisplay.textContent = formatMoney(totalCost);
      if (netProfitDisplay) netProfitDisplay.textContent = formatMoney(netProfit);
    },

    /* Print Invoice button: prints the current form as an invoice preview.
       Does NOT save the memo or change stock — use Save Memo for that.
       After saving, reprint anytime from Order Memos. */
    printCurrentMemo() {
      const validItems = AppState.memoLineItems.filter(it => it.productId);
      if (validItems.length === 0) {
        showToast('Add at least one product first, then print the invoice.', 'warning');
        return;
      }
      const isInsideDhaka = document.querySelector('input[name="deliveryZone"]:checked')?.value === 'inside';
      const deliveryCharge = isInsideDhaka
        ? Number(AppState.settings.delivery_inside_dhaka || 60)
        : Number(AppState.settings.delivery_outside_dhaka || 130);
      const discount = Math.max(0, Number(document.getElementById('memoDiscountInput').value) || 0);
      const subtotal = validItems.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0);
      this.printMemoObject({
        memoId: document.getElementById('generatedMemoIdDisplay').textContent.trim(),
        date: new Date().toISOString(),
        customerName: document.getElementById('memoCustomerName').value.trim() || 'Customer',
        customerPhone: document.getElementById('memoCustomerPhone').value.trim() || 'N/A',
        deliveryAddress: document.getElementById('memoCustomerAddress').value.trim() || '—',
        deliveryZone: isInsideDhaka ? 'Inside Dhaka' : 'Outside Dhaka',
        deliveryCharge, discount, subtotal,
        grandTotal: Math.max(0, (subtotal + deliveryCharge) - discount),
        status: 'Pending',
        createdBy: AppState.currentUser ? AppState.currentUser.name : 'Sales Staff',
        items: JSON.parse(JSON.stringify(validItems))
      });
    },

    async submitMemo(shouldPrint = false) {
      const memoId = document.getElementById('generatedMemoIdDisplay').textContent.trim();
      const customerName = document.getElementById('memoCustomerName').value.trim();
      const customerPhone = document.getElementById('memoCustomerPhone').value.trim();
      const deliveryAddress = document.getElementById('memoCustomerAddress').value.trim();
      const isInsideDhaka = document.querySelector('input[name="deliveryZone"]:checked')?.value === 'inside';
      const deliveryZone = isInsideDhaka ? 'Inside Dhaka' : 'Outside Dhaka';

      if (!customerName) {
        showToast('Please enter the customer name.', 'warning');
        document.getElementById('memoCustomerName').focus();
        return;
      }

      if (!customerPhone) {
        this.showPhoneError('Please enter the customer phone number.');
        showToast('Please enter the customer phone number.', 'warning');
        document.getElementById('memoCustomerPhone').focus();
        return;
      }

      const phoneValidation = this.validateBangladeshiPhone(customerPhone);
      if (!phoneValidation.isValid) {
        this.showPhoneError(phoneValidation.message);
        showToast(phoneValidation.message, 'warning');
        const phoneInput = document.getElementById('memoCustomerPhone');
        if (phoneInput) {
          phoneInput.focus();
          phoneInput.setCustomValidity(phoneValidation.message);
          phoneInput.reportValidity?.();
        }
        return;
      }
      this.clearPhoneError();

      if (!deliveryAddress) {
        showToast('Please enter the delivery address.', 'warning');
        document.getElementById('memoCustomerAddress').focus();
        return;
      }

      const validItems = AppState.memoLineItems.filter(it => it.productId);
      if (validItems.length === 0) {
        showToast('Please select at least one product for this order memo.', 'warning');
        return;
      }

      let subtotal = 0;
      let totalCost = 0;
      validItems.forEach(it => {
        subtotal += Number(it.totalPrice) || 0;
        totalCost += (Number(it.unitCost) || 0) * (Number(it.quantity) || 1);
      });

      const deliveryCharge = isInsideDhaka 
        ? Number(AppState.settings.delivery_inside_dhaka || 60)
        : Number(AppState.settings.delivery_outside_dhaka || 130);

      const discount = Math.max(0, Number(document.getElementById('memoDiscountInput').value) || 0);
      const grandTotal = Math.max(0, (subtotal + deliveryCharge) - discount);
      const orderProfit = (subtotal - discount) - totalCost;

      const memoObject = {
        memoId,
        date: new Date().toISOString(),
        customerName,
        customerPhone,
        deliveryAddress,
        deliveryZone,
        deliveryCharge,
        discount,
        subtotal,
        grandTotal,
        orderCost: totalCost,
        orderProfit,
        status: 'Pending',
        createdBy: AppState.currentUser ? AppState.currentUser.name : 'Sales Staff',
        items: JSON.parse(JSON.stringify(validItems))
      };

      try {
        const admin = isAdmin();
        await runTransaction(db, async (tx) => {
          const memoRef = doc(db, 'memos', memoObject.memoId);
          const existingMemo = await tx.get(memoRef);
          if (existingMemo.exists()) throw new Error('Memo number already exists. Please try again.');
          const stockUpdates = [];
          for (const it of memoObject.items) {
            const pref = doc(db, 'products', it.productId);
            const psnap = await tx.get(pref);
            if (psnap.exists()) {
              const current = num(psnap.data().stock);
              const next = Math.max(0, current - num(it.quantity));
              if (next !== current) stockUpdates.push([pref, next]);
            }
          }
          const { orderCost: oc, orderProfit: op, ...publicMemo } = memoObject;
          publicMemo.items = memoObject.items.map(({ unitCost, ...rest }) => rest);
          publicMemo.createdByUid = AppState.currentUser ? AppState.currentUser.uid : '';
          tx.set(memoRef, publicMemo);
          stockUpdates.forEach(([ref, next]) => tx.update(ref, { stock: next }));
          if (admin) {
            tx.set(doc(db, 'memoFinancials', memoObject.memoId), {
              orderCost: oc, orderProfit: op,
              itemCosts: memoObject.items.map(it => ({ productId: it.productId, unitCost: num(it.unitCost) }))
            });
          }
        });
        if (!admin) { memoObject.orderCost = 0; memoObject.orderProfit = 0;
          memoObject.items.forEach(it => { it.unitCost = 0; }); }
      } catch (err) {
        showToast(`Memo could not be saved: ${err.message}`, 'error', 6000);
        return;
      }

      memoObject.items.forEach(it => {
        const prod = AppState.products.find(p => p.id === it.productId);
        if (prod) {
          prod.stock = Math.max(0, prod.stock - it.quantity);
        }
      });

      AppState.memos.unshift(memoObject);
      Storage.save();

      showToast(`Order Memo ${memoId} created successfully!`, 'success');

      if (shouldPrint) {
        this.printMemoObject(memoObject);
      }

      this.resetMemoForm();
      this.renderDashboard();
      this.renderProducts();
      this.renderMemos();
    },

    getStatusSelectHtml(memoId, status) {
      const s = (status || 'Pending').toLowerCase();
      let colorClass = 'text-amber-400 border-amber-500/40';
      if (s === 'confirmed') colorClass = 'text-gold-300 border-gold-border';
      else if (s === 'shipped') colorClass = 'text-sky-300 border-sky-500/30';
      else if (s === 'delivered') colorClass = 'text-emerald-400 border-emerald-500/40';
      else if (s === 'cancelled') colorClass = 'text-rose-400 border-rose-500/40';

      return `
        <select class="bg-navy-700 ${colorClass} border rounded-lg px-2.5 py-1 text-xs font-semibold focus:outline-none focus:border-gold-500 focus:ring-1 focus:ring-gold-500/20 transition-all cursor-pointer"
                style="background-color: var(--theme-surface);"
                onchange="App.updateMemoStatus('${memoId}', this.value)">
          <option class="bg-navy-900 text-amber-400" style="background-color: var(--theme-background);" value="Pending" ${status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option class="bg-navy-900 text-gold-300" style="background-color: var(--theme-background);" value="Confirmed" ${status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
          <option class="bg-navy-900 text-sky-300" style="background-color: var(--theme-background);" value="Shipped" ${status === 'Shipped' ? 'selected' : ''}>Shipped</option>
          <option class="bg-navy-900 text-emerald-400" style="background-color: var(--theme-background);" value="Delivered" ${status === 'Delivered' ? 'selected' : ''}>Delivered</option>
          <option class="bg-navy-900 text-rose-400" style="background-color: var(--theme-background);" value="Cancelled" ${status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      `;
    },

    /**
     * Memos History View
     */
    renderMemos() {
      const body = document.getElementById('memosTableBody');
      if (!body) return;

      const query = (AppState.searchQueries.memos || '').toLowerCase().trim();
      const statusFilter = document.getElementById('memoStatusFilter')?.value || 'all';

      const filtered = AppState.memos.filter(m => {
        const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
        const matchesQuery = !query ||
          m.memoId.toLowerCase().includes(query) ||
          m.customerName.toLowerCase().includes(query) ||
          (m.customerPhone && m.customerPhone.toLowerCase().includes(query));
        return matchesStatus && matchesQuery;
      });

      if (filtered.length === 0) {
        body.innerHTML = `
          <tr>
            <td colspan="8" class="text-center text-slate-500 py-8">
              No memos found matching your criteria.
            </td>
          </tr>
        `;
        return;
      }

      body.innerHTML = filtered.map(m => `
        <tr class="hover:bg-navy-700/40 transition-colors">
          <td data-label="Memo" class="py-3 px-4 font-mono font-bold text-gold-300">${m.memoId}</td>
          <td data-label="Date" class="py-3 px-4 text-slate-400 text-xs">${formatDate(m.date)}</td>
          <td data-label="Customer" class="py-3 px-4 font-medium text-slate-100">${this.escapeHtml(m.customerName)}</td>
          <td data-label="Phone" class="py-3 px-4 text-slate-400 text-xs">${this.escapeHtml(m.customerPhone || 'N/A')}</td>
          <td data-label="Address" class="py-3 px-4 text-slate-300 text-xs max-w-[200px] truncate" title="${this.escapeHtml(m.deliveryAddress)}">
            ${this.escapeHtml(m.deliveryAddress)}
          </td>
          <td data-label="Total" class="py-3 px-4 font-bold text-gold-400">${formatMoney(m.grandTotal)}</td>
          <td data-label="Status" class="py-3 px-4">
            ${this.getStatusSelectHtml(m.memoId, m.status)}
          </td>
          <td data-label="Action" class="memo-card-actions py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
            <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-navy-700 hover:bg-navy-600 text-slate-200 border border-navy-border transition-all cursor-pointer" onclick="App.viewMemoDetails('${m.memoId}')">Details</button>
            <button class="btn-copy inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-gold-dim hover:bg-gold-500 text-gold-200 hover:text-navy-950 border border-gold-border hover:border-gold-500 transition-all cursor-pointer" onclick="App.copyMemoById('${m.memoId}')" title="Copy customer memo text">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              Copy
            </button>
            <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-transparent hover:bg-gold-dim text-gold-500 hover:text-gold-200 border border-gold-border hover:border-gold-500 transition-all cursor-pointer" onclick="App.printMemoById('${m.memoId}')">Print</button>
          </td>
        </tr>
      `).join('');
    },

    handleMemoSearch() {
      const input = document.getElementById('memoSearchInput');
      AppState.searchQueries.memos = input ? input.value : '';
      clearTimeout(this._memoSearchTimer);
      this._memoSearchTimer = setTimeout(() => this.renderMemos(), 150);
    },

    async updateMemoStatus(memoId, newStatus) {
      const memo = AppState.memos.find(m => m.memoId === memoId);
      if (!memo) return;
      const previous = memo.status;
      memo.status = newStatus;
      try {
        await updateDoc(doc(db, 'memos', memoId), { status: newStatus });
        showToast(`Memo status updated to ${newStatus}`, 'success');
      } catch (err) {
        memo.status = previous;
        showToast(`Failed to update status: ${err.message}`, 'error');
      }
      this.renderDashboard();
      this.renderMemos();
    },

    /**
     * Memo Details Modal
     */
    viewMemoDetails(memoId) {
      const memo = AppState.memos.find(m => m.memoId === memoId);
      if (!memo) return;

      AppState.activeMemoDetails = memo;
      const content = document.getElementById('memoDetailsModalContent');
      const title = document.getElementById('memoDetailsModalTitle');
      if (!content) return;

      title.textContent = `Order Memo: ${memo.memoId}`;

      const isAdmin = AppState.currentUser && AppState.currentUser.role === 'admin';

      content.innerHTML = `
        <div class="flex items-center justify-between pb-3.5 mb-4 border-b border-navy-border/80">
          <div class="flex items-center gap-3">
            <img src="${this.escapeHtml(Branding.getLogo())}" alt="${this.escapeHtml(Branding.getName())}" class="w-11 h-11 object-contain rounded-xl border border-gold-border/40 bg-navy-800 p-1" onerror="this.style.display='none'">
            <div>
              <h3 class="font-serif text-base sm:text-lg font-bold text-gold-100 tracking-wide leading-none">${this.escapeHtml(Branding.getName())}</h3>
              <span class="text-[10px] text-slate-400 uppercase tracking-widest mt-1 block">Official Customer Order Memo</span>
            </div>
          </div>
          <div class="text-right">
            <span class="text-xs sm:text-sm font-bold text-gold-400 font-mono block">${memo.memoId}</span>
            <span class="text-[11px] text-slate-400">${formatDate(memo.date)}</span>
          </div>
        </div>

        <div class="bg-navy-700 border border-navy-border rounded-xl p-4 mb-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div>
              <span class="text-slate-400 block mb-0.5">Customer Name</span>
              <strong class="text-slate-100 font-semibold text-base">${this.escapeHtml(memo.customerName)}</strong>
            </div>
            <div>
              <span class="text-slate-400 block mb-0.5">Phone Number</span>
              <strong class="text-gold-300 font-semibold">${this.escapeHtml(memo.customerPhone || 'N/A')}</strong>
            </div>
            <div class="sm:col-span-2">
              <span class="text-slate-400 block mb-0.5">Delivery Address</span>
              <span class="text-slate-200 leading-relaxed">${this.escapeHtml(memo.deliveryAddress)}</span>
            </div>
            <div>
              <span class="text-slate-400 block mb-0.5">Delivery Zone</span>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gold-dim text-gold-300 border border-gold-border inline-block">${memo.deliveryZone}</span>
            </div>
            <div>
              <span class="text-slate-400 block mb-0.5">Order Date</span>
              <span class="text-slate-200">${formatDate(memo.date)}</span>
            </div>
          </div>
        </div>

        <h4 class="font-serif text-sm font-bold text-gold-100 mb-2">Order Line Items</h4>
        <div class="bg-navy-700 border border-navy-border rounded-xl overflow-hidden mb-4">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-navy-850 text-gold-200 text-xs font-semibold uppercase">
                <th class="py-2.5 px-3">Product Description</th>
                <th class="py-2.5 px-3">Unit Price</th>
                <th class="py-2.5 px-3 text-center">Qty</th>
                <th class="py-2.5 px-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-navy-border/40 text-slate-300">
              ${(memo.items || []).map(it => `
                <tr>
                  <td class="py-2.5 px-3 font-medium text-slate-100">${this.escapeHtml(it.productName)}</td>
                  <td class="py-2.5 px-3">${formatMoney(it.unitPrice)}</td>
                  <td class="py-2.5 px-3 text-center">${it.quantity}</td>
                  <td class="py-2.5 px-3 text-right font-bold text-gold-300">${formatMoney(it.totalPrice)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="bg-navy-700 border border-navy-border rounded-xl p-4 text-xs sm:text-sm space-y-2">
          <div class="flex justify-between text-slate-300">
            <span>Subtotal:</span>
            <span class="font-bold text-slate-100">${formatMoney(memo.subtotal)}</span>
          </div>
          <div class="flex justify-between text-slate-300">
            <span>Delivery Fee:</span>
            <span class="font-bold text-slate-100">${formatMoney(memo.deliveryCharge)}</span>
          </div>
          ${memo.discount > 0 ? `
            <div class="flex justify-between text-rose-400">
              <span>Discount / Advance:</span>
              <span class="font-bold">&minus; ${formatMoney(memo.discount)}</span>
            </div>
          ` : ''}
          <div class="flex justify-between items-center pt-2.5 border-t border-dashed border-gold-border/60">
            <span class="font-bold text-base text-gold-100">Grand Total Payable:</span>
            <span class="font-bold text-xl text-gold-400">${formatMoney(memo.grandTotal)}</span>
          </div>

          ${isAdmin ? `
            <div class="flex justify-between items-center pt-2 border-t border-emerald-500/20 text-xs text-emerald-400">
              <span>Total Cost: ${formatMoney(memo.orderCost || 0)}</span>
              <strong>Estimated Net Profit: ${formatMoney(memo.orderProfit || 0)}</strong>
            </div>
          ` : ''}
        </div>
      `;

      document.getElementById('memoDetailsModal').classList.add('open');
    },

    closeMemoDetailsModal() {
      document.getElementById('memoDetailsModal').classList.remove('open');
    },

    printActiveMemo() {
      if (AppState.activeMemoDetails) {
        this.printMemoObject(AppState.activeMemoDetails);
      }
    },

    printMemoById(memoId) {
      const memo = AppState.memos.find(m => m.memoId === memoId);
      if (memo) this.printMemoObject(memo);
    },

    /**
     * Official Invoice Printing Engine
     */
    printMemoObject(memo) {
      const printArea = document.getElementById('printInvoiceArea');
      if (!printArea) return;

      const shopName = Branding.getName();
      const shopLogo = Branding.getLogo();
      const shopPhone = formatBdPhone(AppState.settings.shop_phone);
      const shopAddress = AppState.settings.shop_address || 'Dhaka, Bangladesh';
      const footerNote = AppState.settings.invoice_footer_note || `Thank you for shopping with ${shopName}!`;

      printArea.innerHTML = `
        <div class="inv-header flex justify-between items-start border-b-2 border-gold-500 pb-3 mb-5">
          <div class="inv-brand flex items-center gap-4">
            <img src="${this.escapeHtml(shopLogo)}" alt="${this.escapeHtml(shopName)}" class="w-16 h-16 object-contain rounded-lg border border-slate-200 p-0.5" onerror="this.style.display='none'" />
            <div>
              <h1 class="font-serif text-2xl font-bold text-navy-800 m-0 tracking-wider">${this.escapeHtml(shopName)}</h1>
              <p class="text-xs text-slate-500 uppercase tracking-widest mt-1">Official Customer Order Memo</p>
              <div class="text-xs text-slate-600 mt-1">
                ${this.escapeHtml(shopAddress)}<br>
                Hotline / WhatsApp: ${this.escapeHtml(shopPhone)}
              </div>
            </div>
          </div>
          <div class="inv-meta text-right text-xs text-slate-700">
            <div class="text-base font-bold text-navy-900 mb-1">MEMO: ${memo.memoId}</div>
            <div><strong>Date:</strong> ${formatDate(memo.date)}</div>
            <div><strong>Created By:</strong> ${this.escapeHtml(memo.createdBy || 'Staff')}</div>
            <div class="mt-1"><strong>Zone:</strong> ${memo.deliveryZone}</div>
          </div>
        </div>

        <div class="inv-customer-box bg-slate-50 border border-slate-200 rounded-lg p-3.5 mb-5 grid grid-cols-2 gap-3 text-xs">
          <div>
            <div class="text-[10px] uppercase font-bold text-slate-500 mb-0.5">Billed To</div>
            <strong class="text-sm text-navy-900 font-bold block">${this.escapeHtml(memo.customerName)}</strong>
            <div class="mt-0.5">Phone: <strong>${this.escapeHtml(memo.customerPhone || 'N/A')}</strong></div>
          </div>
          <div>
            <div class="text-[10px] uppercase font-bold text-slate-500 mb-0.5">Delivery Destination</div>
            <div class="text-slate-800 leading-relaxed">${this.escapeHtml(memo.deliveryAddress)}</div>
          </div>
        </div>

        <table class="inv-table w-full border-collapse mb-5 text-xs">
          <thead>
            <tr class="bg-navy-900 text-white">
              <th class="p-2 text-left w-[8%] font-semibold uppercase text-[10px]">#</th>
              <th class="p-2 text-left w-[52%] font-semibold uppercase text-[10px]">Description</th>
              <th class="p-2 text-right w-[15%] font-semibold uppercase text-[10px]">Unit Price</th>
              <th class="p-2 text-center w-[10%] font-semibold uppercase text-[10px]">Qty</th>
              <th class="p-2 text-right w-[15%] font-semibold uppercase text-[10px]">Total</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 text-slate-800">
            ${(memo.items || []).map((it, idx) => `
              <tr>
                <td class="p-2">${idx + 1}</td>
                <td class="p-2 font-bold text-[13px]">${this.escapeHtml(it.productName)}</td>
                <td class="p-2 text-right">৳ ${Number(it.unitPrice).toLocaleString('en-IN')}</td>
                <td class="p-2 text-center">${it.quantity}</td>
                <td class="p-2 text-right font-bold">৳ ${Number(it.totalPrice).toLocaleString('en-IN')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="inv-totals-wrap flex justify-end mb-6">
          <div class="inv-totals-box w-72 text-xs space-y-1">
            <div class="inv-totals-row flex justify-between text-slate-600">
              <span>Items Subtotal:</span>
              <span class="font-semibold text-slate-800">৳ ${Number(memo.subtotal).toLocaleString('en-IN')}</span>
            </div>
            <div class="inv-totals-row flex justify-between text-slate-600">
              <span>Delivery Charge:</span>
              <span class="font-semibold text-slate-800">৳ ${Number(memo.deliveryCharge).toLocaleString('en-IN')}</span>
            </div>
            ${memo.discount > 0 ? `
              <div class="inv-totals-row flex justify-between text-rose-600 font-medium">
                <span>Discount / Advance:</span>
                <span>- ৳ ${Number(memo.discount).toLocaleString('en-IN')}</span>
              </div>
            ` : ''}
            <div class="inv-totals-row grand flex justify-between border-t-2 border-navy-900 pt-2 font-bold text-sm text-navy-900">
              <span>Grand Total:</span>
              <span>৳ ${Number(memo.grandTotal).toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        <div class="inv-footer border-t border-dashed border-slate-300 pt-4 mt-20 flex justify-between items-end text-xs text-slate-500">
          <div class="max-w-[65%]">
            <strong class="text-navy-900">Note:</strong><br>
            <span>${this.escapeHtml(footerNote)}</span>
          </div>
          <div class="inv-sign-line text-center border-t border-slate-400 w-44 pt-1 mt-14 font-semibold text-slate-700">
            Authorized Signature
          </div>
        </div>
      `;

      // Pre-load check: ensure logo finishes loading before triggering window.print()
      let printed = false;
      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        window.print();
      };

      const logoImg = printArea.querySelector('.inv-brand img');
      if (logoImg && !logoImg.complete) {
        logoImg.onload = triggerPrint;
        logoImg.onerror = triggerPrint;
        setTimeout(triggerPrint, 400); // Failsafe timeout
      } else {
        triggerPrint();
      }
    },

    /**
     * Format Memo for Clipboard (Strict Customer-Facing Layout)
     */
    formatMemoForClipboard(memo) {
      const shopName = Branding.getName();
      const lines = [];
      lines.push(shopName);
      lines.push('Customer Order Memo');
      lines.push('');
      lines.push(`Memo No: ${memo.memoId}`);
      lines.push(`Date: ${formatDate(memo.date)}`);
      lines.push('');
      lines.push(`Customer Name: ${memo.customerName || 'Customer'}`);
      lines.push(`Phone: ${memo.customerPhone || 'N/A'}`);
      lines.push(`Address: ${memo.deliveryAddress || 'N/A'}`);
      lines.push('');
      lines.push('Products:');

      const items = memo.items || [];
      if (items.length > 0) {
        items.forEach((it, idx) => {
          const unitP = Number(it.unitPrice) || 0;
          const qty = Number(it.quantity) || 1;
          const lineTotal = Number(it.totalPrice) || (unitP * qty);
          if (qty > 1) {
            lines.push(`${idx + 1}. ${it.productName} (৳${unitP.toLocaleString('en-IN')}) x ${qty} = ৳${lineTotal.toLocaleString('en-IN')}`);
          } else {
            lines.push(`${idx + 1}. ${it.productName} x 1 = ৳${lineTotal.toLocaleString('en-IN')}`);
          }
        });
      } else {
        lines.push('(No items)');
      }

      lines.push('');
      lines.push(`Subtotal: ৳${Number(memo.subtotal || 0).toLocaleString('en-IN')}`);
      const zoneLabel = memo.deliveryZone ? ` (${memo.deliveryZone})` : '';
      lines.push(`Delivery Charge${zoneLabel}: ৳${Number(memo.deliveryCharge || 0).toLocaleString('en-IN')}`);
      if (Number(memo.discount) > 0) {
        lines.push(`Discount / Advance: - ৳${Number(memo.discount).toLocaleString('en-IN')}`);
      }
      lines.push(`Grand Total: ৳${Number(memo.grandTotal || 0).toLocaleString('en-IN')}`);
      lines.push('');
      lines.push(`Thank you for shopping with ${shopName}.`);

      return lines.join('\n');
    },

    /**
     * Copy Plain Text to Clipboard with Desktop & Mobile Fallbacks
     */
    async copyMemoTextToClipboard(text) {
      if (!text) {
        showToast('No memo text available to copy.', 'warning');
        return false;
      }

      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          copied = true;
        } else {
          throw new Error('Fallback required');
        }
      } catch (err) {
        try {
          const textArea = document.createElement('textarea');
          textArea.value = text;
          textArea.style.position = 'fixed';
          textArea.style.top = '0';
          textArea.style.left = '-9999px';
          textArea.setAttribute('readonly', '');
          document.body.appendChild(textArea);
          textArea.focus();
          textArea.select();
          copied = document.execCommand('copy');
          document.body.removeChild(textArea);
        } catch (fallbackErr) {
          copied = false;
        }
      }

      if (copied) {
        showToast('Memo copied successfully!', 'success', 3500);
        return true;
      } else {
        try {
          window.prompt('Copy memo text below (Ctrl+C / Cmd+C):', text);
          showToast('Memo text ready to copy.', 'info');
          return true;
        } catch (e) {
          showToast('Failed to copy memo to clipboard.', 'error');
          return false;
        }
      }
    },

    copyMemoById(memoId) {
      const memo = AppState.memos.find(m => m.memoId === memoId);
      if (!memo) {
        showToast('Order memo not found to copy.', 'error');
        return;
      }
      const text = this.formatMemoForClipboard(memo);
      this.copyMemoTextToClipboard(text);
    },

    copyActiveMemo() {
      if (!AppState.activeMemoDetails) {
        showToast('No active memo to copy.', 'error');
        return;
      }
      const text = this.formatMemoForClipboard(AppState.activeMemoDetails);
      this.copyMemoTextToClipboard(text);
    },

    copyCurrentDraftMemo() {
      const memoId = document.getElementById('generatedMemoIdDisplay').textContent.trim();
      const customerName = document.getElementById('memoCustomerName').value.trim();
      const customerPhone = document.getElementById('memoCustomerPhone').value.trim();
      const deliveryAddress = document.getElementById('memoCustomerAddress').value.trim();
      const isInsideDhaka = document.querySelector('input[name="deliveryZone"]:checked')?.value === 'inside';
      const deliveryZone = isInsideDhaka ? 'Inside Dhaka' : 'Outside Dhaka';

      if (!customerName || !customerPhone || !deliveryAddress) {
        showToast('Please fill in Customer Name, Phone, and Address first.', 'warning');
        return;
      }

      const phoneValidation = this.validateBangladeshiPhone(customerPhone);
      if (!phoneValidation.isValid) {
        this.showPhoneError(phoneValidation.message);
        showToast(phoneValidation.message, 'warning');
        document.getElementById('memoCustomerPhone')?.focus();
        return;
      }

      const validItems = AppState.memoLineItems.filter(it => it.productId);
      if (validItems.length === 0) {
        showToast('Please select at least one product for the memo.', 'warning');
        return;
      }

      let subtotal = 0;
      validItems.forEach(it => {
        subtotal += (Number(it.totalPrice) || 0);
      });

      const deliveryCharge = isInsideDhaka 
        ? Number(AppState.settings.delivery_inside_dhaka || 60)
        : Number(AppState.settings.delivery_outside_dhaka || 130);

      const discount = Math.max(0, Number(document.getElementById('memoDiscountInput').value) || 0);
      const grandTotal = Math.max(0, (subtotal + deliveryCharge) - discount);

      const draftMemo = {
        memoId,
        date: new Date().toISOString(),
        customerName,
        customerPhone,
        deliveryAddress,
        deliveryZone,
        deliveryCharge,
        discount,
        subtotal,
        grandTotal,
        items: validItems
      };

      const text = this.formatMemoForClipboard(draftMemo);
      this.copyMemoTextToClipboard(text);
    },

    /**
     * Team Management (Admin Only)
     */
    renderTeam() {
      const body = document.getElementById('teamTableBody');
      if (!body) return;
      const me = AppState.currentUser;
      body.innerHTML = AppState.teamMembers.map(u => {
        const isSelf = me && u.id === me.uid;
        const active = u.status === 'active';
        return `
        <tr class="hover:bg-navy-700/40 transition-colors">
          <td data-label="ID" class="team-id-cell py-3 px-4 font-mono text-xs text-gold-300" title="${this.escapeHtml(u.id)}">${this.escapeHtml(u.id.length > 10 ? u.id.slice(0, 8) + '…' : u.id)}</td>
          <td data-label="Name" class="py-3 px-4 font-medium text-slate-100">${this.escapeHtml(u.name)}${isSelf ? ' <span class="text-[10px] text-gold-400 font-bold">(You)</span>' : ''}</td>
          <td data-label="Email" class="py-3 px-4 text-slate-400 text-xs">${this.escapeHtml(u.email)}</td>
          <td class="py-3 px-4">
            <select class="bg-navy-700 border border-navy-border rounded-lg px-2 py-1 text-xs font-semibold text-slate-100 focus:outline-none focus:border-gold-500 cursor-pointer"
              onchange="App.changeMemberRole('${u.id}', this.value)" ${isSelf ? 'disabled title="You cannot change your own role"' : ''}>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>ADMIN</option>
              <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>STAFF</option>
            </select>
          </td>
          <td class="py-3 px-4"><span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${active ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-600 border border-rose-500/30'}">${this.escapeHtml(u.status)}</span></td>
          <td data-label="Created" class="py-3 px-4 text-slate-400 text-xs">${formatDate(u.createdAt)}</td>
          <td data-label="Action" class="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
            <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-navy-700 hover:bg-navy-600 text-slate-200 border border-navy-border transition-all cursor-pointer" onclick="App.sendMemberPasswordReset('${u.id}')" title="Email a password reset link to this member">Reset Password</button>
            ${isSelf ? '<span class="text-xs text-slate-500 font-mono">You</span>' : `
              <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/30 text-amber-700 border border-amber-500/30 transition-all cursor-pointer" onclick="App.toggleMemberStatus('${u.id}')">${active ? 'Deactivate' : 'Reactivate'}</button>
              <button class="px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-500/15 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-500/30 transition-all cursor-pointer" onclick="App.deleteTeamMember('${u.id}')">Delete</button>
            `}
          </td>
        </tr>`;
      }).join('');
    },

    activeAdminCount() {
      return AppState.teamMembers.filter(u => u.role === 'admin' && u.status === 'active').length;
    },

    openTeamMemberModal() {
      document.getElementById('teamFormName').value = '';
      document.getElementById('teamFormEmail').value = '';
      document.getElementById('teamFormPassword').value = '';
      document.getElementById('teamFormRole').value = 'staff';
      document.getElementById('teamModal').classList.add('open');
    },

    closeTeamModal() {
      document.getElementById('teamModal').classList.remove('open');
    },

    async saveTeamMember() {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const name = document.getElementById('teamFormName').value.trim();
      const email = document.getElementById('teamFormEmail').value.trim().toLowerCase();
      const password = document.getElementById('teamFormPassword').value;
      const role = document.getElementById('teamFormRole').value === 'admin' ? 'admin' : 'staff';
      if (!name || !email || !password) { showToast('Please fill all required member fields.', 'warning'); return; }
      if (password.length < 6) { showToast('Password must be at least 6 characters.', 'warning'); return; }
      if (AppState.teamMembers.some(u => (u.email || '').toLowerCase() === email)) {
        showToast('A team member with this email already exists.', 'warning'); return;
      }
      /* Secondary app instance: creating the member must not sign the admin out. */
      let secondaryApp = null;
      try {
        secondaryApp = initializeApp(firebaseConfig, 'member-' + Date.now());
        const secondaryAuth = getAuth(secondaryApp);
        const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
        const member = { name, email, role, status: 'active', createdAt: new Date().toISOString() };
        await setDoc(doc(db, 'users', cred.user.uid), member);
        await signOut(secondaryAuth);
        AppState.teamMembers.push({ id: cred.user.uid, ...member });
        this.closeTeamModal();
        this.renderTeam();
        showToast(`Team member "${name}" created. They can now log in with their email and password.`, 'success', 5000);
      } catch (err) {
        const msg = err.code === 'auth/email-already-in-use'
          ? 'This email already has a Firebase login. Use a different email, or add their profile from the Firebase console.'
          : err.message;
        showToast(`Error: ${msg}`, 'error', 6000);
      } finally {
        if (secondaryApp) { try { await deleteApp(secondaryApp); } catch (e) {} }
      }
    },

    async changeMemberRole(id, newRole) {
      if (!isAdmin()) return;
      const member = AppState.teamMembers.find(u => u.id === id);
      if (!member || member.role === newRole) return;
      if (member.role === 'admin' && newRole !== 'admin' && member.status === 'active' && this.activeAdminCount() <= 1) {
        showToast('Cannot demote the last active admin.', 'error');
        this.renderTeam(); return;
      }
      try {
        await updateDoc(doc(db, 'users', id), { role: newRole });
        member.role = newRole;
        showToast(`${member.name} is now ${newRole}.`, 'success');
      } catch (err) { showToast(`Error: ${err.message}`, 'error'); }
      this.renderTeam();
    },

    async toggleMemberStatus(id) {
      if (!isAdmin()) return;
      const member = AppState.teamMembers.find(u => u.id === id);
      if (!member) return;
      const next = member.status === 'active' ? 'inactive' : 'active';
      if (next === 'inactive' && member.role === 'admin' && this.activeAdminCount() <= 1) {
        showToast('Cannot deactivate the last active admin.', 'error'); return;
      }
      if (!confirm(`${next === 'inactive' ? 'Deactivate' : 'Reactivate'} ${member.name}?`)) return;
      try {
        await updateDoc(doc(db, 'users', id), { status: next });
        member.status = next;
        showToast(`${member.name} is now ${next}.`, 'success');
      } catch (err) { showToast(`Error: ${err.message}`, 'error'); }
      this.renderTeam();
    },

    async sendMemberPasswordReset(id) {
      if (!isAdmin()) return;
      const member = AppState.teamMembers.find(u => u.id === id);
      if (!member || !member.email) return;
      if (!confirm(`Send a password reset link to ${member.email}? They will set a new password from that email link.`)) return;
      try {
        await sendPasswordResetEmail(auth, member.email);
        showToast(`Password reset link sent to ${member.email}. Ask them to check inbox/spam and set a new password.`, 'success', 6000);
      } catch (err) { showToast(`Error: ${err.message}`, 'error', 5000); }
    },

    async deleteTeamMember(id) {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const member = AppState.teamMembers.find(u => u.id === id);
      if (!member) return;
      if (AppState.currentUser && id === AppState.currentUser.uid) {
        showToast('You cannot delete your own account.', 'error'); return;
      }
      if (member.role === 'admin' && member.status === 'active' && this.activeAdminCount() <= 1) {
        showToast('Cannot delete the last active admin.', 'error'); return;
      }
      if (!confirm(`Remove ${member.name} from the team? They will no longer be able to use the site. (Their Firebase login itself can be removed in the Firebase console.)`)) return;
      try {
        await deleteDoc(doc(db, 'users', id));
      } catch (err) { showToast(`Error: ${err.message}`, 'error', 5000); return; }
      AppState.teamMembers = AppState.teamMembers.filter(u => u.id !== id);
      this.renderTeam();
      showToast('Team member removed.', 'info');
    },

    /**
     * Settings Management
     */
    populateSettingsForm() {
      const s = AppState.settings;
      const insideInput = document.getElementById('settingInsideDhaka');
      const outsideInput = document.getElementById('settingOutsideDhaka');
      const prefixInput = document.getElementById('settingMemoPrefix');
      const websiteNameInput = document.getElementById('settingWebsiteName');
      const shopNameInput = document.getElementById('settingShopName');
      const phoneInput = document.getElementById('settingShopPhone');
      const addrInput = document.getElementById('settingShopAddress');
      const footerInput = document.getElementById('settingInvoiceFooter');

      if (insideInput) insideInput.value = s.delivery_inside_dhaka || '60';
      if (outsideInput) outsideInput.value = s.delivery_outside_dhaka || '130';
      if (prefixInput) prefixInput.value = s.memo_prefix || 'AM';
      if (websiteNameInput) websiteNameInput.value = Branding.getName();
      if (shopNameInput) shopNameInput.value = Branding.getName();
      if (phoneInput) phoneInput.value = formatBdPhone(s.shop_phone);
      if (addrInput) addrInput.value = s.shop_address || 'Gulshan 2, Dhaka';
      if (footerInput) footerInput.value = s.invoice_footer_note || '';

      Branding.apply();
    },

    /**
     * Branding: Save Website Name
     */
    async saveWebsiteName() {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required to modify website branding.', 'error');
        return;
      }

      const input = document.getElementById('settingWebsiteName');
      const newName = input ? input.value.trim() : '';
      if (!newName) {
        showToast('Website name cannot be empty.', 'warning');
        return;
      }

      Branding.setName(newName);
      const shopInput = document.getElementById('settingShopName');
      if (shopInput) shopInput.value = newName;

      Storage.save();
      Branding.apply();

      try { await saveSettingsToCloud({              shop_name: newName}); } catch (e) { console.warn('Settings sync warning:', e); }

      showToast(`Website name updated to "${newName}".`, 'success');
    },

    /**
     * Branding: Handle Logo File Selection
     */
    handleLogoFileSelect(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
      const validExtensions = /\.(png|jpe?g|webp|svg)$/i;

      if (!validTypes.includes(file.type) && !validExtensions.test(file.name)) {
        showToast('Unsupported format! Please upload a PNG, JPG, WEBP, or SVG file.', 'error', 4000);
        event.target.value = '';
        return;
      }

      // Max 2MB file size
      if (file.size > 2 * 1024 * 1024) {
        showToast('File size exceeds 2MB limit! Please upload a smaller image file.', 'error', 4000);
        event.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target.result;
        AppState._pendingLogoData = dataUrl;

        const previewImg = document.getElementById('settingLogoPreviewImg');
        if (previewImg) previewImg.src = dataUrl;

        const badge = document.getElementById('logoStatusBadge');
        if (badge) {
          badge.textContent = 'Preview (Unsaved)';
          badge.className = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40';
        }

        const info = document.getElementById('logoUploadFileInfo');
        if (info) {
          const sizeKb = (file.size / 1024).toFixed(1);
          info.innerHTML = `<span class="text-gold-300 truncate">${this.escapeHtml(file.name)}</span><span>${sizeKb} KB</span>`;
        }

        showToast('Logo preview loaded. Click "Save Logo" to apply permanently.', 'info');
      };
      reader.onerror = () => {
        showToast('Failed to read the selected image file.', 'error');
      };
      reader.readAsDataURL(file);
    },

    /**
     * Branding: Handle Direct Logo URL Input
     */
    handleLogoUrlInput(event) {
      const url = event.target.value.trim();
      if (!url) {
        if (!AppState._pendingLogoData) {
          Branding.apply();
        }
        return;
      }

      AppState._pendingLogoData = url;
      const previewImg = document.getElementById('settingLogoPreviewImg');
      if (previewImg) previewImg.src = url;

      const badge = document.getElementById('logoStatusBadge');
      if (badge) {
        badge.textContent = 'Preview (Unsaved)';
        badge.className = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40';
      }
    },

    /**
     * Branding: Optimize Image to Lightweight Data URL
     * Keeps aspect ratio perfectly intact and creates crisp, compact base64
     */
    async optimizeLogoDataUrl(dataUrl) {
      // SVGs or remote URLs don't need raster compression
      if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/svg+xml')) {
        return dataUrl;
      }

      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 400; // Optimal for crisp high-DPI logo display
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;

          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          // Preserve transparency using PNG
          const optimized = canvas.toDataURL('image/png', 0.9);
          resolve(optimized);
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
    },

    /**
     * Branding: Save Logo Permanently
     */
    async saveLogo() {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required to modify website branding.', 'error');
        return;
      }

      let candidateLogo = AppState._pendingLogoData;
      const urlInput = document.getElementById('settingLogoUrlInput');
      if (!candidateLogo && urlInput && urlInput.value.trim()) {
        candidateLogo = urlInput.value.trim();
      }

      if (!candidateLogo) {
        showToast('Please upload an image or enter a logo URL first.', 'warning');
        return;
      }

      showToast('Processing and saving logo...', 'info');

      try {
        const finalLogo = await this.optimizeLogoDataUrl(candidateLogo);
        if (finalLogo.startsWith('data:') && finalLogo.length > 700000) {
          showToast('Logo image is too large to save. Please use a smaller image or a logo URL.', 'error', 6000);
          return;
        }
        Branding.setLogo(finalLogo);
        delete AppState._pendingLogoData;

        Storage.save();
        Branding.apply();

        try { await saveSettingsToCloud({                shop_logo: finalLogo,
                shop_name: Branding.getName()}); } catch (err) { console.warn('Settings sync warning:', err); }

        const fileInput = document.getElementById('settingLogoFileInput');
        if (fileInput) fileInput.value = '';

        showToast('Brand logo successfully saved and persisted!', 'success');
      } catch (err) {
        showToast(`Failed to save logo: ${err.message}`, 'error');
      }
    },

    /**
     * Branding: Remove Custom Logo
     */
    async removeLogo() {
      if (AppState.currentUser && AppState.currentUser.role !== 'admin') {
        showToast('Unauthorized: Administrator privilege required to modify website branding.', 'error');
        return;
      }

      if (!Branding.hasCustomLogo() && !AppState._pendingLogoData) {
        showToast('Default logo is already in use.', 'info');
        return;
      }

      Branding.removeLogo();
      delete AppState._pendingLogoData;

      const fileInput = document.getElementById('settingLogoFileInput');
      if (fileInput) fileInput.value = '';
      const urlInput = document.getElementById('settingLogoUrlInput');
      if (urlInput) urlInput.value = '';
      const info = document.getElementById('logoUploadFileInfo');
      if (info) {
        info.innerHTML = '<span>Formats: PNG, JPG, WEBP, SVG</span><span>Max: 2MB</span>';
      }

      Storage.save();
      Branding.apply();

      try { await saveSettingsToCloud({              shop_logo: '',
              shop_name: Branding.getName()}); } catch (e) { console.warn('Settings sync warning:', e); }

      showToast('Custom logo removed. Default logo restored.', 'info');
    },

    async saveSettings() {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const s = AppState.settings;
      s.delivery_inside_dhaka = document.getElementById('settingInsideDhaka').value.trim();
      s.delivery_outside_dhaka = document.getElementById('settingOutsideDhaka').value.trim();
      s.memo_prefix = document.getElementById('settingMemoPrefix').value.trim() || 'AM';
      const websiteNameInput = document.getElementById('settingWebsiteName');
      s.shop_name = (websiteNameInput && websiteNameInput.value.trim())
        ? websiteNameInput.value.trim()
        : document.getElementById('settingShopName').value.trim();
      s.shop_phone = formatBdPhone(document.getElementById('settingShopPhone').value.trim());
      s.shop_address = document.getElementById('settingShopAddress').value.trim();
      s.invoice_footer_note = document.getElementById('settingInvoiceFooter').value.trim();
      Storage.save();
      Branding.apply();
      try {
        await saveSettingsToCloud({
          delivery_inside_dhaka: s.delivery_inside_dhaka,
          delivery_outside_dhaka: s.delivery_outside_dhaka,
          memo_prefix: s.memo_prefix, shop_name: s.shop_name,
          shop_logo: s.shop_logo || '', shop_phone: s.shop_phone,
          shop_address: s.shop_address, invoice_footer_note: s.invoice_footer_note,
          theme: s.theme || DEFAULT_THEME
        });
        showToast('Settings saved to Firebase.', 'success');
      } catch (err) {
        showToast(`Settings saved on this device, but Firebase update failed: ${err.message}`, 'warning', 6000);
      }
      this.renderMemoCreationOptions();
    },

    /* ---------------- Theme (Settings) ---------------- */
    populateThemeForm() {
      const theme = Object.assign({}, DEFAULT_THEME, AppState.settings.theme || {});
      THEME_ROLES.forEach(role => {
        const color = document.getElementById(`themeColor-${role}`);
        const hex = document.getElementById(`themeHex-${role}`);
        if (color) color.value = normalizeHex(theme[role]) || DEFAULT_THEME[role];
        if (hex && document.activeElement !== hex) hex.value = normalizeHex(theme[role]) || DEFAULT_THEME[role];
      });
    },

    onThemeInput(role, value, source) {
      const hex = normalizeHex(value);
      const hexInput = document.getElementById(`themeHex-${role}`);
      const colorInput = document.getElementById(`themeColor-${role}`);
      if (!hex) {
        if (source === 'hex' && hexInput) hexInput.classList.add('border-rose-500');
        return;
      }
      if (hexInput) { hexInput.classList.remove('border-rose-500'); if (source !== 'hex') hexInput.value = hex; }
      if (colorInput && source !== 'color') colorInput.value = hex;
      AppState.settings.theme = Object.assign({}, DEFAULT_THEME, AppState.settings.theme, { [role]: hex });
      applyTheme(AppState.settings.theme);   // live preview
      Storage.save();
    },

    async saveTheme() {
      if (!isAdmin()) { showToast('Unauthorized: Administrator privilege required.', 'error'); return; }
      const theme = {};
      for (const role of THEME_ROLES) {
        const hexInput = document.getElementById(`themeHex-${role}`);
        const hex = normalizeHex(hexInput ? hexInput.value : '');
        if (!hex) {
          showToast(`Invalid hex code for ${role}. Use a code like #2F7A6D (a # sign, then 6 letters/numbers).`, 'error', 6000);
          if (hexInput) { hexInput.classList.add('border-rose-500'); hexInput.focus(); }
          return;
        }
        theme[role] = hex;
      }
      AppState.settings.theme = theme;
      applyTheme(theme);
      Storage.save();
      try {
        await saveSettingsToCloud({ theme });
        showToast('Theme saved. It will apply for everyone who logs in.', 'success');
      } catch (err) {
        showToast(`Theme applied on this device, but Firebase save failed: ${err.message}`, 'warning', 6000);
      }
    },

    async resetTheme() {
      if (!isAdmin()) return;
      AppState.settings.theme = Object.assign({}, DEFAULT_THEME);
      applyTheme(AppState.settings.theme);
      Storage.save();
      this.populateThemeForm();
      try { await saveSettingsToCloud({ theme: AppState.settings.theme }); } catch (e) {}
      showToast('Theme reset to ANZA MART default colours.', 'success');
    },

    openSettingsModal() {
      this.navigateTo('settings');
    },

    /* ---------------- Authentication ---------------- */
    async handleAuthClick() {
      if (AppState.currentUser) {
        try { await signOut(auth); } catch (e) {}
        const passInput = document.getElementById('loginPassword');
        if (passInput) passInput.value = '';
        showToast('You have been logged out securely.', 'info', 3000);
      } else {
        this.showLoginScreen();
      }
    },

    toggleMode() {
      setMode(getMode() === 'dark' ? 'light' : 'dark');
      applyTheme(AppState.settings.theme);
      syncModeButtons();
    },

    togglePasswordVisibility(inputId, btnId) {
      const input = document.getElementById(inputId);
      const btn = document.getElementById(btnId);
      if (!input) return;
      if (input.type === 'password') { input.type = 'text'; if (btn) btn.textContent = 'Hide'; }
      else { input.type = 'password'; if (btn) btn.textContent = 'Show'; }
    },

    async submitLogin() {
      const email = document.getElementById('loginEmail').value.trim().toLowerCase();
      const password = document.getElementById('loginPassword').value;
      const btn = document.getElementById('loginSubmitBtn');
      if (!email || !password) { showToast('Please enter your email and password.', 'warning'); return; }
      if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
      try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast('Welcome back!', 'success');
        /* onAuthStateChanged loads the profile + data and opens the dashboard. */
      } catch (err) {
        const messages = {
          'auth/invalid-credential': 'Wrong email or password. Please check and try again.',
          'auth/user-not-found': 'No account found with this email. Ask the admin to add you in the Team section.',
          'auth/wrong-password': 'Wrong password. Please try again, or use "Forgot password?".',
          'auth/invalid-email': 'Please enter a valid email address.',
          'auth/too-many-requests': 'Too many failed attempts. Please wait a few minutes and try again.',
          'auth/network-request-failed': 'Network problem. Check your internet connection and try again.'
        };
        showToast(messages[err.code] || `Login failed: ${err.message}`, 'error', 6000);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Sign In to Dashboard'; }
      }
    },

    async forgotPassword() {
      const email = document.getElementById('loginEmail').value.trim().toLowerCase();
      if (!email) {
        showToast('Type your email address above first, then tap "Forgot password?".', 'warning', 5000);
        document.getElementById('loginEmail')?.focus();
        return;
      }
      try {
        await sendPasswordResetEmail(auth, email);
        showToast(`Password reset link sent to ${email}. Open that email (check spam too) and set a new password.`, 'success', 7000);
      } catch (err) {
        showToast(`Could not send reset link: ${err.message}`, 'error', 6000);
      }
    },

    /* -------- Own password change (previous password required) -------- */
    openChangePasswordModal() {
      ['changePassCurrent', 'changePassNew', 'changePassConfirm'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
      });
      document.getElementById('changePasswordModal')?.classList.add('open');
    },

    closeChangePasswordModal() {
      document.getElementById('changePasswordModal')?.classList.remove('open');
    },

    async changeOwnPassword() {
      const current = document.getElementById('changePassCurrent').value;
      const next = document.getElementById('changePassNew').value;
      const confirmPass = document.getElementById('changePassConfirm').value;
      if (!auth.currentUser) { showToast('Please log in first.', 'warning'); return; }
      if (!current) { showToast('Enter your previous (current) password first.', 'warning'); return; }
      if (next.length < 6) { showToast('New password must be at least 6 characters.', 'warning'); return; }
      if (next !== confirmPass) { showToast('New password and confirm password do not match.', 'warning'); return; }
      if (next === current) { showToast('New password must be different from the previous password.', 'warning'); return; }
      try {
        const credential = EmailAuthProvider.credential(auth.currentUser.email, current);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, next);
        this.closeChangePasswordModal();
        showToast('Password changed successfully. Use the new password next time you log in.', 'success', 6000);
      } catch (err) {
        const msg = (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password')
          ? 'Previous password is wrong. Please check and try again.'
          : err.message;
        showToast(`Password change failed: ${msg}`, 'error', 6000);
      }
    },

    /**
     * Utility: HTML Escape
     */
    escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }
  };


  /* ---- Number inputs: replace ugly native spinners with big +/- steppers.
     Wraps every input[type=number] (including dynamically rendered ones via
     MutationObserver) in .num-stepper with large tap targets. Fires the
     same input/change events typing would, so existing oninput handlers
     (discount totals, qty, profit preview) keep working. ---- */
  function enhanceNumberInputs(root) {
    (root || document).querySelectorAll('input[type="number"]:not([data-stepper]):not([data-no-stepper])').forEach(input => {
      if (input.closest('.num-stepper')) { input.dataset.stepper = '1'; return; }
      input.dataset.stepper = '1';
      const wrap = document.createElement('span');
      wrap.className = 'num-stepper' + (input.classList.contains('w-10') || input.classList.contains('w-16') ? ' num-stepper-compact' : '');
      input.parentNode.insertBefore(wrap, input);
      const mkBtn = (label, dir) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'num-step-btn';
        b.textContent = label;
        b.setAttribute('aria-label', dir > 0 ? 'Increase value' : 'Decrease value');
        b.addEventListener('click', () => {
          const step = parseFloat(input.step) > 0 ? parseFloat(input.step) : 1;
          const min = input.min !== '' ? parseFloat(input.min) : -Infinity;
          const max = input.max !== '' ? parseFloat(input.max) : Infinity;
          let val = (parseFloat(input.value) || 0) + dir * step;
          val = Math.min(max, Math.max(min, Math.round(val * 100) / 100));
          input.value = val;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        return b;
      };
      wrap.appendChild(mkBtn('\u2212', -1));
      wrap.appendChild(input);
      wrap.appendChild(mkBtn('+', 1));
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    enhanceNumberInputs(document);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1) enhanceNumberInputs(n.parentNode || document);
      }));
    }).observe(document.body, { childList: true, subtree: true });
  });

  // Bootstrap when DOM ready
  document.addEventListener('DOMContentLoaded', () => {
    window.App.init();
  });
})();
