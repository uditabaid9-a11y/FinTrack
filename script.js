/* ---------------------------------------------
   FinTrack Pro — app logic
   All data lives in localStorage. No backend.
--------------------------------------------- */

const STORAGE_KEYS = {
  transactions: "fintrack_transactions",
  profile: "fintrack_profile",
  theme: "fintrack_theme"
};

// Static reference rates against USD, used only to convert
// between the currencies offered in the app.
const CURRENCIES = {
  USD: { symbol: "$", rate: 1 },
  EUR: { symbol: "€", rate: 0.92 },
  GBP: { symbol: "£", rate: 0.78 },
  INR: { symbol: "₹", rate: 83.3 },
  JPY: { symbol: "¥", rate: 156.5 }
};

let state = {
  transactions: [],
  profile: { name: "", currency: "USD" },
  filter: "all",
  pendingType: "income"
};

// ---------- storage helpers ----------

function loadState(){
  try{
    const tx = localStorage.getItem(STORAGE_KEYS.transactions);
    const profile = localStorage.getItem(STORAGE_KEYS.profile);
    if(tx) state.transactions = JSON.parse(tx);
    if(profile) state.profile = JSON.parse(profile);
  }catch(e){
    console.warn("Could not read saved data, starting fresh.", e);
  }
}

function saveTransactions(){
  localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(state.transactions));
}

function saveProfile(){
  localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(state.profile));
}

// ---------- currency helpers ----------

// amountUSD -> value in target currency
function fromUSD(amountUSD, code){
  return amountUSD * CURRENCIES[code].rate;
}

// value entered in `code` -> USD, for storage
function toUSD(amount, code){
  return amount / CURRENCIES[code].rate;
}

function formatMoney(amountUSD){
  const code = state.profile.currency;
  const value = fromUSD(amountUSD, code);
  const symbol = CURRENCIES[code].symbol;
  const decimals = code === "JPY" ? 0 : 2;
  return symbol + value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

// ---------- DOM refs ----------

const el = {
  currencySelect: document.getElementById("currencySelect"),
  themeToggle: document.getElementById("themeToggle"),
  sunIcon: document.getElementById("themeIconSun"),
  moonIcon: document.getElementById("themeIconMoon"),
  profileBtn: document.getElementById("profileBtn"),
  profileInitial: document.getElementById("profileInitial"),
  greetName: document.getElementById("greetName"),

  balanceAmount: document.getElementById("balanceAmount"),
  balanceCurrencySymbol: document.getElementById("balanceCurrencySymbol"),
  totalIncome: document.getElementById("totalIncome"),
  totalExpense: document.getElementById("totalExpense"),

  chartCanvas: document.getElementById("flowChart"),
  chartEmpty: document.getElementById("chartEmpty"),

  txForm: document.getElementById("txForm"),
  txTitle: document.getElementById("txTitle"),
  txAmount: document.getElementById("txAmount"),
  txDate: document.getElementById("txDate"),
  btnIncome: document.getElementById("btnIncome"),
  btnExpense: document.getElementById("btnExpense"),

  txList: document.getElementById("txList"),
  listEmpty: document.getElementById("listEmpty"),
  filterBtns: document.querySelectorAll(".filter-btn"),

  resetBtn: document.getElementById("resetBtn"),
  resetModal: document.getElementById("resetModal"),
  cancelReset: document.getElementById("cancelReset"),
  confirmReset: document.getElementById("confirmReset"),

  profileModal: document.getElementById("profileModal"),
  nameInput: document.getElementById("nameInput"),
  prefCurrency: document.getElementById("prefCurrency"),
  closeProfile: document.getElementById("closeProfile"),
  saveProfile: document.getElementById("saveProfile")
};

// ---------- rendering ----------

function render(){
  renderProfileBits();
  renderBalance();
  renderList();
  renderChart();
}

function renderProfileBits(){
  const name = state.profile.name.trim();
  el.greetName.textContent = name || "you";
  el.profileInitial.textContent = (name ? name[0] : "Y").toUpperCase();
  el.currencySelect.value = state.profile.currency;
  el.balanceCurrencySymbol.textContent = CURRENCIES[state.profile.currency].symbol;
}

function renderBalance(){
  let incomeUSD = 0, expenseUSD = 0;
  state.transactions.forEach(t => {
    if(t.type === "income") incomeUSD += t.amountUSD;
    else expenseUSD += t.amountUSD;
  });
  const balanceUSD = incomeUSD - expenseUSD;

  const code = state.profile.currency;
  const decimals = code === "JPY" ? 0 : 2;
  el.balanceAmount.textContent = fromUSD(balanceUSD, code).toLocaleString(undefined, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
  el.totalIncome.textContent = formatMoney(incomeUSD);
  el.totalExpense.textContent = formatMoney(expenseUSD);
}

function getFiltered(){
  if(state.filter === "all") return state.transactions;
  return state.transactions.filter(t => t.type === state.filter);
}

function renderList(){
  const items = [...getFiltered()].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  el.txList.innerHTML = "";

  if(items.length === 0){
    el.listEmpty.style.display = "block";
    return;
  }
  el.listEmpty.style.display = "none";

  items.forEach(t => {
    const li = document.createElement("li");
    li.className = "tx-item " + t.type;

    const glyph = t.type === "income" ? "+" : "–";
    const dateLabel = new Date(t.date + "T00:00:00").toLocaleDateString(undefined, {
      month: "short", day: "numeric"
    });

    li.innerHTML = `
      <div class="tx-left">
        <span class="tx-glyph">${glyph}</span>
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(t.title)}</div>
          <div class="tx-date">${dateLabel}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount">${t.type === "income" ? "+" : "-"}${formatMoney(t.amountUSD)}</span>
        <button class="tx-delete" data-id="${t.id}" aria-label="Delete transaction" title="Delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    `;
    el.txList.appendChild(li);
  });
}

function escapeHtml(str){
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------- chart ----------

function renderChart(){
  const canvas = el.chartCanvas;
  const ctx = canvas.getContext("2d");

  // Match backing resolution to display size for crisp lines
  const cssWidth = canvas.clientWidth || 600;
  const cssHeight = 160;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  if(state.transactions.length === 0){
    el.chartEmpty.style.display = "block";
    return;
  }
  el.chartEmpty.style.display = "none";

  // group by date, last 7 distinct days that have activity
  const byDate = {};
  state.transactions.forEach(t => {
    if(!byDate[t.date]) byDate[t.date] = { income: 0, expense: 0 };
    byDate[t.date][t.type] += t.amountUSD;
  });
  const dates = Object.keys(byDate).sort().slice(-7);

  const styles = getComputedStyle(document.body);
  const incomeColor = styles.getPropertyValue("--accent-income").trim();
  const expenseColor = styles.getPropertyValue("--accent-expense").trim();
  const inkFaint = styles.getPropertyValue("--ink-faint").trim();

  const padding = { top: 12, bottom: 20, left: 8, right: 8 };
  const plotW = cssWidth - padding.left - padding.right;
  const plotH = cssHeight - padding.top - padding.bottom;

  const maxVal = Math.max(
    1,
    ...dates.map(d => Math.max(byDate[d].income, byDate[d].expense))
  );

  const groupW = plotW / dates.length;
  const barW = Math.min(18, groupW * 0.28);

  dates.forEach((d, i) => {
    const groupX = padding.left + i * groupW + groupW / 2;
    const incomeH = (byDate[d].income / maxVal) * (plotH - 10);
    const expenseH = (byDate[d].expense / maxVal) * (plotH - 10);

    ctx.fillStyle = incomeColor;
    roundRectBar(ctx, groupX - barW - 3, padding.top + plotH - incomeH, barW, incomeH);

    ctx.fillStyle = expenseColor;
    roundRectBar(ctx, groupX + 3, padding.top + plotH - expenseH, barW, expenseH);

    ctx.fillStyle = inkFaint;
    ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    const label = new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
    ctx.fillText(label, groupX, cssHeight - 4);
  });
}

function roundRectBar(ctx, x, y, w, h){
  const r = Math.min(4, w / 2);
  h = Math.max(h, 2);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

// ---------- events ----------

function setType(type){
  state.pendingType = type;
  el.btnIncome.classList.toggle("active", type === "income");
  el.btnExpense.classList.toggle("active", type === "expense");
}

el.btnIncome.addEventListener("click", () => setType("income"));
el.btnExpense.addEventListener("click", () => setType("expense"));

el.txForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = el.txTitle.value.trim();
  const amount = parseFloat(el.txAmount.value);
  const date = el.txDate.value;

  if(!title || !amount || amount <= 0 || !date) return;

  const tx = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(),
    title,
    type: state.pendingType,
    amountUSD: toUSD(amount, state.profile.currency),
    date,
    createdAt: Date.now()
  };

  state.transactions.push(tx);
  saveTransactions();
  render();

  el.txForm.reset();
  el.txDate.value = today();
  setType("income");
  el.txTitle.focus();
});

el.txList.addEventListener("click", (e) => {
  const btn = e.target.closest(".tx-delete");
  if(!btn) return;
  const id = btn.dataset.id;
  state.transactions = state.transactions.filter(t => t.id !== id);
  saveTransactions();
  render();
});

el.filterBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    el.filterBtns.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.filter = btn.dataset.filter;
    renderList();
  });
});

el.currencySelect.addEventListener("change", () => {
  state.profile.currency = el.currencySelect.value;
  saveProfile();
  render();
});

// theme

function applyTheme(theme){
  document.body.classList.toggle("dark", theme === "dark");
  el.sunIcon.style.display = theme === "dark" ? "none" : "block";
  el.moonIcon.style.display = theme === "dark" ? "block" : "none";
  renderChart();
}

el.themeToggle.addEventListener("click", () => {
  const isDark = document.body.classList.contains("dark");
  const next = isDark ? "light" : "dark";
  localStorage.setItem(STORAGE_KEYS.theme, next);
  applyTheme(next);
});

// profile modal

el.profileBtn.addEventListener("click", () => {
  el.nameInput.value = state.profile.name;
  el.prefCurrency.value = state.profile.currency;
  el.profileModal.hidden = false;
  el.nameInput.focus();
});

el.closeProfile.addEventListener("click", () => el.profileModal.hidden = true);

el.saveProfile.addEventListener("click", () => {
  state.profile.name = el.nameInput.value.trim();
  state.profile.currency = el.prefCurrency.value;
  saveProfile();
  el.profileModal.hidden = true;
  render();
});

el.profileModal.addEventListener("click", (e) => {
  if(e.target === el.profileModal) el.profileModal.hidden = true;
});

// reset modal

el.resetBtn.addEventListener("click", () => el.resetModal.hidden = false);
el.cancelReset.addEventListener("click", () => el.resetModal.hidden = true);
el.resetModal.addEventListener("click", (e) => {
  if(e.target === el.resetModal) el.resetModal.hidden = true;
});
el.confirmReset.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.transactions);
  localStorage.removeItem(STORAGE_KEYS.profile);
  localStorage.removeItem(STORAGE_KEYS.theme);
  location.reload();
});

window.addEventListener("resize", renderChart);

// ---------- init ----------

function today(){
  return new Date().toISOString().slice(0, 10);
}

function init(){
  loadState();
  el.txDate.value = today();

  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || "light";
  applyTheme(savedTheme);

  setType("income");
  render();
}

init();
