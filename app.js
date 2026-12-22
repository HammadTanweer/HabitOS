const STORAGE_KEY = "habitOS_data_v2";

const PILLARS = {
  Sleep: "🌙",
  Water: "💧",
  Exercise: "💪",
  Mind: "🧠",
  "Screen Time": "📵",
  Hygiene: "🧼"
};

const defaultState = {
  user: {
    xp: 0,
    level: 1,
    coins: 0,
    streak: 0,
    bestStreak: 0,
    streakFreezes: 0,
    hardMode: true,
    rolloverHour: 4,
    onboardingDone: false,
    lastActiveDate: new Date().toISOString().split("T")[0]
  },
  pillarXp: {
    Sleep: 0,
    Water: 0,
    Exercise: 0,
    Mind: 0,
    "Screen Time": 0,
    Hygiene: 0
  },
  habits: [
    { id: "h1", title: "Sleep 7.5+ Hours", pillar: "Sleep", xpReward: 25, requiredForStreak: true, done: false },
    { id: "h2", title: "Drink 2.5L Water", pillar: "Water", xpReward: 20, requiredForStreak: true, done: false },
    { id: "h3", title: "20 min Exercise / Mobility", pillar: "Exercise", xpReward: 30, requiredForStreak: true, done: false },
    { id: "h4", title: "Read 15 Pages", pillar: "Mind", xpReward: 25, requiredForStreak: true, done: false },
    { id: "h5", title: "No Reels Before Noon", pillar: "Screen Time", xpReward: 20, requiredForStreak: false, done: false },
    { id: "h6", title: "Skincare & Haircare Routine", pillar: "Hygiene", xpReward: 20, requiredForStreak: true, done: false }
  ],
  history: {}
};

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

const xpNeededForLevel = (level) => level * 100;

function getRank(level) {
  if (level >= 25) return "S-Rank";
  if (level >= 18) return "A-Rank";
  if (level >= 12) return "B-Rank";
  if (level >= 7) return "C-Rank";
  if (level >= 4) return "D-Rank";
  return "E-Rank";
}

function applyXp(amount, pillar) {
  state.user.xp += amount;
  state.user.coins = Math.max(0, state.user.coins + Math.round(amount / 2));
  if (pillar && state.pillarXp[pillar] !== undefined) {
    state.pillarXp[pillar] = Math.max(0, state.pillarXp[pillar] + amount);
  }

  // Handle Level Up
  while (state.user.xp >= xpNeededForLevel(state.user.level)) {
    state.user.xp -= xpNeededForLevel(state.user.level);
    state.user.level += 1;
    state.user.coins += 25; // Level-up coin bonus
  }

  // Handle Level Down if unchecking drops below 0
  while (state.user.xp < 0 && state.user.level > 1) {
    state.user.level -= 1;
    state.user.xp += xpNeededForLevel(state.user.level);
  }
  if (state.user.xp < 0) state.user.xp = 0;
}

function formatToday() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short"
  });
}

function renderPillars() {
  const grid = document.getElementById("pillars-grid");
  grid.innerHTML = "";
  Object.entries(PILLARS).forEach(([name, icon]) => {
    const pxp = state.pillarXp[name] || 0;
    const plvl = Math.floor(pxp / 100) + 1;
    const progress = pxp % 100;

    const card = document.createElement("div");
    card.className = "bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col gap-1.5";
    card.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium">${icon} ${name}</span>
        <span class="text-[10px] text-zinc-400">Lv.${plvl}</span>
      </div>
      <div class="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
        <div class="h-full bg-red-500 rounded-full transition-all duration-300" style="width: ${progress}%"></div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function render() {
  document.getElementById("today-date").textContent = formatToday();
  document.getElementById("streak-count").textContent = state.user.streak;
  document.getElementById("coin-count").textContent = state.user.coins;
  document.getElementById("level-num").textContent = state.user.level;
  document.getElementById("rank-badge").textContent = getRank(state.user.level);

  const needed = xpNeededForLevel(state.user.level);
  document.getElementById("xp-current").textContent = state.user.xp;
  document.getElementById("xp-needed").textContent = needed;
  const pct = Math.min((state.user.xp / needed) * 100, 100);
  document.getElementById("xp-bar").style.width = `${pct}%`;

  const doneCount = state.habits.filter((h) => h.done).length;
  document.getElementById("progress-text").textContent = `${doneCount}/${state.habits.length} done`;

  renderPillars();

  const list = document.getElementById("habit-list");
  list.innerHTML = "";

  state.habits.forEach((habit) => {
    const row = document.createElement("div");
    row.className =
      "flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3";

    row.innerHTML = `
      <label class="flex items-center gap-3 flex-1 cursor-pointer">
        <input type="checkbox" ${habit.done ? "checked" : ""}
          class="w-5 h-5 accent-red-600 rounded cursor-pointer shrink-0" />
        <div>
          <p class="text-sm font-medium ${habit.done ? "habit-done" : ""}">${habit.title}</p>
          <p class="text-[11px] text-zinc-500">
            ${PILLARS[habit.pillar] || "•"} ${habit.pillar} • +${habit.xpReward} XP ${habit.requiredForStreak ? "• Required" : "• Bonus"}
          </p>
        </div>
      </label>
      <button class="delete-btn text-zinc-600 hover:text-red-500 text-xs px-2 py-1" title="Delete quest">✕</button>
    `;

    row.querySelector("input").addEventListener("change", (e) => {
      habit.done = e.target.checked;
      applyXp(habit.done ? habit.xpReward : -habit.xpReward, habit.pillar);
      saveState();
      render();
    });

    row.querySelector(".delete-btn").addEventListener("click", () => {
      state.habits = state.habits.filter((h) => h.id !== habit.id);
      saveState();
      render();
    });

    list.appendChild(row);
  });
}

// Add Custom Quest
document.getElementById("add-habit-btn").addEventListener("click", () => {
  const titleInput = document.getElementById("new-title");
  const pillar = document.getElementById("new-pillar").value;
  const xp = Math.max(5, parseInt(document.getElementById("new-xp").value, 10) || 20);
  const requiredForStreak = document.getElementById("new-required").checked;
  const title = titleInput.value.trim();

  if (!title) return;

  state.habits.push({
    id: "h_" + Date.now(),
    title,
    pillar,
    xpReward: xp,
    requiredForStreak,
    done: false
  });
  titleInput.value = "";
  saveState();
  render();
});

// Bottom Tab Navigation
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    document.getElementById(`tab-${target}`).classList.remove("hidden");

    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("text-red-500", b === btn);
      b.classList.toggle("text-zinc-500", b !== btn);
    });
  });
});

render();
