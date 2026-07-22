const form = document.getElementById('watch-form');
const storeSelect = document.getElementById('store-select');
const itemInput = document.getElementById('item-input');
const watchlistEl = document.getElementById('watchlist');
const toggleButton = document.getElementById('toggle-monitor');
const clearButton = document.getElementById('clear-watchlist');
const statusPill = document.getElementById('status-pill');

let watchlist = [];
let monitoring = false;
let timer = null;

const STORAGE_KEY = 'price-watcher-items';

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getSeededPrice(itemName, appName, currentPrice) {
  const lowerName = itemName.toLowerCase();
  const appMultiplier = {
    Amazon: 1.03,
    Flipkart: 0.99,
    Walmart: 1.01,
    Myntra: 1.02
  }[appName] || 1;

  let base = 199;
  if (lowerName.includes('phone')) base = 799;
  if (lowerName.includes('laptop')) base = 1299;
  if (lowerName.includes('headphone')) base = 249;
  if (lowerName.includes('watch')) base = 459;
  if (lowerName.includes('shoe')) base = 329;
  if (lowerName.includes('bag')) base = 199;

  const seeded = base * appMultiplier;
  const drift = Math.sin(seeded + lowerName.length) * 15;
  const next = Math.max(99, Math.round(seeded + drift));
  return currentPrice ? Math.max(99, Math.round(currentPrice + (next - seeded) / 4)) : next;
}

function loadWatchlist() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    watchlist = [
      {
        id: uid(),
        name: 'wireless headphones',
        app: 'Amazon',
        price: 249,
        lastChange: 0,
        trend: 'steady'
      }
    ];
    saveWatchlist();
    return;
  }

  try {
    watchlist = JSON.parse(saved);
  } catch {
    watchlist = [];
  }
}

function saveWatchlist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
}

function formatPrice(value) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function renderWatchlist() {
  if (!watchlist.length) {
    watchlistEl.innerHTML = '<li class="empty-state">No items tracked yet. Add one to start watching prices.</li>';
    return;
  }

  watchlistEl.innerHTML = watchlist
    .map((item) => {
      const trendClass = item.trend === 'up' ? 'trend-up' : item.trend === 'down' ? 'trend-down' : '';
      const trendText = item.trend === 'up' ? `▲ ${Math.abs(item.lastChange)}` : item.trend === 'down' ? `▼ ${Math.abs(item.lastChange)}` : 'No change yet';
      return `
        <li class="watch-item">
          <div class="watch-meta">
            <strong>${item.name}</strong>
            <span>${item.app}</span>
            <span>${trendText}</span>
          </div>
          <div class="price-block">
            <div class="price">${formatPrice(item.price)}</div>
            <div class="${trendClass}">${item.trend === 'steady' ? 'Steady' : item.trend === 'up' ? 'Price increased' : 'Price dropped'}</div>
          </div>
          <button class="remove-btn" data-id="${item.id}">Remove</button>
        </li>
      `;
    })
    .join('');
}

function addItem(name, app) {
  const trimmed = name.trim();
  if (!trimmed) return;

  const newItem = {
    id: uid(),
    name: trimmed.toLowerCase(),
    app,
    price: getSeededPrice(trimmed, app, null),
    lastChange: 0,
    trend: 'steady'
  };

  watchlist.unshift(newItem);
  saveWatchlist();
  renderWatchlist();
}

function updatePrices() {
  let changed = false;
  watchlist = watchlist.map((item) => {
    const previousPrice = item.price;
    const nextPrice = getSeededPrice(item.name, item.app, previousPrice);
    let nextTrend = 'steady';
    let lastChange = 0;

    if (nextPrice > previousPrice) {
      nextTrend = 'up';
      lastChange = nextPrice - previousPrice;
    } else if (nextPrice < previousPrice) {
      nextTrend = 'down';
      lastChange = previousPrice - nextPrice;
    }

    if (nextPrice !== previousPrice && Notification.permission === 'granted') {
      const message = `${item.name} on ${item.app} is now ${formatPrice(nextPrice)}`;
      new Notification('Price update', { body: message });
      changed = true;
    }

    return { ...item, price: nextPrice, trend: nextTrend, lastChange };
  });

  saveWatchlist();
  renderWatchlist();

  if (changed) {
    statusPill.textContent = 'Prices updated';
  }
}

function startMonitoring() {
  if (!watchlist.length) {
    statusPill.textContent = 'Add at least one item first';
    return;
  }

  if (!('Notification' in window)) {
    statusPill.textContent = 'Notifications unavailable';
    return;
  }

  if (Notification.permission === 'default') {
    Notification.requestPermission();
  }

  monitoring = true;
  toggleButton.textContent = 'Stop monitoring';
  statusPill.textContent = 'Monitoring active';
  renderWatchlist();

  timer = setInterval(updatePrices, 6000);
}

function stopMonitoring() {
  monitoring = false;
  toggleButton.textContent = 'Start monitoring';
  statusPill.textContent = 'Monitoring paused';
  if (timer) clearInterval(timer);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  addItem(itemInput.value, storeSelect.value);
  form.reset();
  itemInput.focus();
});

toggleButton.addEventListener('click', () => {
  if (monitoring) {
    stopMonitoring();
  } else {
    startMonitoring();
  }
});

clearButton.addEventListener('click', () => {
  watchlist = [];
  saveWatchlist();
  renderWatchlist();
  stopMonitoring();
});

const installButton = document.getElementById('install-app');
const installBanner = document.getElementById('install-banner');
let deferredPrompt = null;

watchlistEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-id]');
  if (!button) return;
  const id = button.getAttribute('data-id');
  watchlist = watchlist.filter((item) => item.id !== id);
  saveWatchlist();
  renderWatchlist();
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  if (installBanner) {
    installBanner.classList.remove('hidden');
  }
});

if (installButton) {
  installButton.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choiceResult = await deferredPrompt.userChoice;
    if (choiceResult.outcome === 'accepted') {
      installButton.textContent = 'Installed';
      installButton.classList.add('hidden');
      if (installBanner) installBanner.classList.add('hidden');
    }
    deferredPrompt = null;
  });
}

window.addEventListener('appinstalled', () => {
  if (installButton) {
    installButton.textContent = 'Installed';
  }
  if (installBanner) {
    installBanner.classList.add('hidden');
  }
});

loadWatchlist();
renderWatchlist();
