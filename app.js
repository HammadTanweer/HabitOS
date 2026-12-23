const STORAGE_KEY = "habitOS_data_v4";

const PILLARS = {
  Sleep: "🌙",
  Water: "💧",
  Exercise: "💪",
  Mind: "🧠",
  "Screen Time": "📵",
  Hygiene: "🧼"
};

const BOSSES = [
  { name: "Procrastination Wraith", maxHp: 120, xpReward: 100, coinReward: 60 },
  { name: "Doomscroll Golem", maxHp: 180, xpReward: 140, coinReward: 80 },
  { name: "Sleep Deprivation Shade", maxHp: 240, xpReward: 180, coinReward: 100 },
  { name: "Comfort Zone Leviathan", maxHp: 320, xpReward: 250, coinReward: 150 }
];

function getLogicalDateString(rolloverHour = 4) {
  const now = new Date();
  if (now.getHours() < rolloverHour) {
    now.setDate(now.getDate() - 1);
  }
  return now.toISOString().split("T")[0];
}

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
    challengeDay: 1,
    lastActiveDate: getLogicalDateString(4),
    bossIndex: 0,
    bossHp: BOSSES[0].maxHp,
    bossesDefeated: 0,
    lastLog: ""
  },
  plan: {
    water: { now: 1.5, goal: 3.0 },
    sleep: { now: 6, goal: 8 },
    exercise: { now: 15, goal: 45 },
    read: { now: 5, goal: 25 },
    screen: { now: 5, goal: 2 }
  },
  pillarXp: {
    Sleep: 0,
    Water: 0,
    Exercise: 0,
    Mind: 0,
    "Screen Time": 0,
    Hygiene: 0
  },
  habits: [],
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

function getScaledTarget(now, goal, day, decimals = 1) {
  const week = Math.min(Math.floor((day - 1) / 7) + 1, 10);
  const progress = (week - 1) / 9;
  const val = now + (goal - now) * progress;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function generateScaledQuests(preserveCustom = true) {
  const d = state.user.challengeDay || 1;
  const p = state.plan;

  const waterTarget = getScaledTarget(p.water.now, p.water.goal, d, 1);
  const sleepTarget = getScaledTarget(p.sleep.now, p.sleep.goal, d, 1);
  const exTarget = Math.round(getScaledTarget(p.exercise.now, p.exercise.goal, d, 0));
  const readTarget = Math.round(getScaledTarget(p.read.now, p.read.goal, d, 0));
  const screenTarget = getScaledTarget(p.screen.now, p.screen.goal, d, 1);

  const customHabits = preserveCustom ? state.habits.filter((h) => !h.isSystem) : [];
  const prevDone = {};
  state.habits.forEach((h) => {
    if (h.isSystem) prevDone[h.id] = h.done;
  });

  const systemHabits = [
    { id: "sys_sleep", isSystem: true, title: `Sleep ${sleepTarget}+ Hours`, pillar: "Sleep", xpReward: 25, requiredForStreak: true, done: !!prevDone.sys_sleep },
    { id: "sys_water", isSystem: true, title: `Drink ${waterTarget}L Water`, pillar: "Water", xpReward: 20, requiredForStreak: true, done: !!prevDone.sys_water },
    { id: "sys_ex", isSystem: true, title: `${exTarget} min Exercise / Mobility`, pillar: "Exercise", xpReward: 30, requiredForStreak: true, done: !!prevDone.sys_ex },
    { id: "sys_read", isSystem: true, title: `Read ${readTarget} Pages`, pillar: "Mind", xpReward: 25, requiredForStreak: true, done: !!prevDone.sys_read },
    { id: "sys_screen", isSystem: true, title: `Screen Time under ${screenTarget} hrs`, pillar: "Screen Time", xpReward: 20, requiredForStreak: false, done: !!prevDone.sys_screen },
    { id: "sys_hygiene", isSystem: true, title: "Skincare & Haircare Routine", pillar: "Hygiene", xpReward: 20, requiredForStreak: true, done: !!prevDone.sys_hygiene }
  ];

  state.habits = [...systemHabits, ...customHabits];
}

function applyXp(amount, pillar, earnCoins = true) {
  state.user.xp += amount;
  if (earnCoins) {
    state.user.coins = Math.max(0, state.user.coins + Math.round(amount / 2));
  }
  if (pillar && state.pillarXp[pillar] !== undefined) {
    state.pillarXp[pillar] = Math.max(0, state.pillarXp[pillar] + amount);
  }

  while (state.user.xp >= xpNeededForLevel(state.user.level)) {
    state.user.xp -= xpNeededForLevel(state.user.level);
    state.user.level += 1;
    state.user.coins += 25;
  }
  while (state.user.xp < 0 && state.user.level > 1) {
    state.user.level -= 1;
    state.user.xp += xpNeededForLevel(state.user.level);
  }
  if (state.user.xp < 0) state.user.xp = 0;
}

function damageBoss(dmg) {
  const boss = BOSSES[state.user.bossIndex % BOSSES.length];
  state.user.bossHp = Math.min(boss.maxHp, state.user.bossHp - dmg);

  if (state.user.bossHp <= 0) {
    state.user.bossesDefeated += 1;
    applyXp(boss.xpReward, null, false);
    state.user.coins += boss.coinReward;
    state.user.lastLog = `Defeated ${boss.name}! +${boss.xpReward} XP & +${boss.coinReward} coins.`;
    state.user.bossIndex = (state.user.bossIndex + 1) % BOSSES.length;
    state.user.bossHp = BOSSES[state.user.bossIndex].maxHp;
  }
}

function performDayRollover(newDateStr) {
  const required = state.habits.filter((h) => h.requiredForStreak);
  const allRequiredDone = required.length > 0 && required.every((h) => h.done);
  const doneCount = state.habits.filter((h) => h.done).length;

  state.history[state.user.lastActiveDate] = {
    completed: doneCount,
    total: state.habits.length,
    success: allRequiredDone
  };

  if (allRequiredDone) {
    state.user.streak += 1;
    state.user.bestStreak = Math.max(state.user.bestStreak, state.user.streak);
    state.user.lastLog = `Day cleared! Streak is now ${state.user.streak} 🔥`;
  } else if (state.user.streakFreezes > 0) {
    state.user.streakFreezes -= 1;
    state.user.lastLog = `Missed required quest — Streak Freeze used! (${state.user.streakFreezes} left)`;
  } else if (state.user.hardMode) {
    state.user.streak = 0;
    applyXp(-30, null, false);
    state.user.lastLog = `Hard Mode penalty! Streak reset & -30 XP.`;
  } else {
    state.user.streak = 0;
    state.user.lastLog = `Streak reset. Start fresh today.`;
  }

  state.user.challengeDay = Math.min(66, (state.user.challengeDay || 1) + 1);
  state.habits.forEach((h) => (h.done = false));
  generateScaledQuests(true);
  state.user.lastActiveDate = newDateStr;
  saveState();
}

function checkAutoRollover() {
  const todayLogical = getLogicalDateString(state.user.rolloverHour || 4);
  if (state.user.onboardingDone && state.user.lastActiveDate !== todayLogical) {
    performDayRollover(todayLogical);
  }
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

function renderBoss() {
  const boss = BOSSES[state.user.bossIndex % BOSSES.length];
  document.getElementById("boss-name").textContent = boss.name;
  document.getElementById("boss-reward").textContent = `+${boss.xpReward} XP • +${boss.coinReward} 🪙`;
  document.getElementById("boss-hp").textContent = state.user.bossHp;
  document.getElementById("boss-max-hp").textContent = boss.maxHp;
  const pct = Math.max(0, Math.min(100, (state.user.bossHp / boss.maxHp) * 100));
  document.getElementById("boss-bar").style.width = `${pct}%`;
  document.getElementById("freeze-count").textContent = state.user.streakFreezes;
  document.getElementById("hardmode-toggle").checked = state.user.hardMode;
  document.getElementById("system-log").textContent = state.user.lastLog || "";
}

function render() {
  const day = state.user.challengeDay || 1;
  const week = Math.min(Math.floor((day - 1) / 7) + 1, 10);

  document.getElementById("today-date").textContent = formatToday();
  document.getElementById("streak-count").textContent = state.user.streak;
  document.getElementById("coin-count").textContent = state.user.coins;
  document.getElementById("level-num").textContent = state.user.level;
  document.getElementById("rank-badge").textContent = getRank(state.user.level);
  document.getElementById("day-counter").textContent = `Day ${day} / 66`;
  document.getElementById("week-badge").textContent = `Week ${week}`;

  const needed = xpNeededForLevel(state.user.level);
  document.getElementById("xp-current").textContent = state.user.xp;
  document.getElementById("xp-needed").textContent = needed;
  document.getElementById("xp-bar").style.width = `${Math.min((state.user.xp / needed) * 100, 100)}%`;

  const doneCount = state.habits.filter((h) => h.done).length;
  document.getElementById("progress-text").textContent = `${doneCount}/${state.habits.length} done`;

  renderPillars();
  renderBoss();

  const list = document.getElementById("habit-list");
  list.innerHTML = "";
  state.habits.forEach((habit) => {
    const row = document.createElement("div");
    row.className = "flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3";
    row.innerHTML = `
      <label class="flex items-center gap-3 flex-1 cursor-pointer">
        <input type="checkbox" ${habit.done ? "checked" : ""} class="w-5 h-5 accent-red-600 rounded cursor-pointer shrink-0" />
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
      damageBoss(habit.done ? habit.xpReward : -habit.xpReward);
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

  document.getElementById("onboarding-modal").classList.toggle("hidden", state.user.onboardingDone);
}

// Quiz Submission
document.getElementById("quiz-form").addEventListener("submit", (e) => {
  e.preventDefault();
  state.plan = {
    water: { now: parseFloat(document.getElementById("q-water-now").value) || 1.5, goal: parseFloat(document.getElementById("q-water-goal").value) || 3.0 },
    sleep: { now: parseFloat(document.getElementById("q-sleep-now").value) || 6, goal: parseFloat(document.getElementById("q-sleep-goal").value) || 8 },
    exercise: { now: parseFloat(document.getElementById("q-ex-now").value) || 15, goal: parseFloat(document.getElementById("q-ex-goal").value) || 45 },
    read: { now: parseFloat(document.getElementById("q-read-now").value) || 5, goal: parseFloat(document.getElementById("q-read-goal").value) || 25 },
    screen: { now: parseFloat(document.getElementById("q-screen-now").value) || 5, goal: parseFloat(document.getElementById("q-screen-goal").value) || 2 }
  };
  state.user.onboardingDone = true;
  state.user.lastActiveDate = getLogicalDateString(state.user.rolloverHour || 4);
  generateScaledQuests(true);
  saveState();
  render();
});

// Shop Buttons
document.querySelectorAll(".shop-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.dataset.item;
    if (item === "freeze" && state.user.coins >= 50) {
      state.user.coins -= 50;
      state.user.streakFreezes += 1;
      state.user.lastLog = "Bought 1 Streak Freeze ❄️";
    } else if (item === "bomb" && state.user.coins >= 40) {
      state.user.coins -= 40;
      damageBoss(40);
      if (!state.user.lastLog.includes("Defeated")) state.user.lastLog = "Boss Bomb dealt 40 DMG! 💣";
    } else if (item === "elixir" && state.user.coins >= 35) {
      state.user.coins -= 35;
      applyXp(50, null, false);
      state.user.lastLog = "Drank XP Elixir! +50 XP 🧪";
    } else {
      state.user.lastLog = "Not enough coins!";
    }
    saveState();
    render();
  });
});

// System Rules & Test Buttons
document.getElementById("hardmode-toggle").addEventListener("change", (e) => {
  state.user.hardMode = e.target.checked;
  saveState();
});

document.getElementById("retake-quiz-btn").addEventListener("click", () => {
  state.user.onboardingDone = false;
  saveState();
  render();
});

document.getElementById("sim-day-btn").addEventListener("click", () => {
  performDayRollover(getLogicalDateString(state.user.rolloverHour || 4) + "_sim_" + Date.now());
  render();
});

document.getElementById("sim-week-btn").addEventListener("click", () => {
  state.user.challengeDay = Math.min(66, (state.user.challengeDay || 1) + 7);
  generateScaledQuests(true);
  state.user.lastLog = `Skipped ahead to Day ${state.user.challengeDay}. Targets updated.`;
  saveState();
  render();
});

// Add Custom Quest
document.getElementById("add-habit-btn").addEventListener("click", () => {
  const titleInput = document.getElementById("new-title");
  const title = titleInput.value.trim();
  if (!title) return;
  state.habits.push({
    id: "h_" + Date.now(),
    isSystem: false,
    title,
    pillar: document.getElementById("new-pillar").value,
    xpReward: Math.max(5, parseInt(document.getElementById("new-xp").value, 10) || 20),
    requiredForStreak: document.getElementById("new-required").checked,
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

checkAutoRollover();
render();
// ==========================================
// DAY 5: FOCUS TIMER & BOOK SUMMARIES
// ==========================================
const BOOK_SUMMARIES = [
  {
    id: "bk_atomic",
    title: "Atomic Habits",
    author: "James Clear",
    mins: "3 min",
    takeaways: [
      "1% better every day compounds into massive long-term change.",
      "Make good habits obvious, attractive, easy, and satisfying.",
      "Focus on systems (daily quests), not just distant goals."
    ]
  },
  {
    id: "bk_deepwork",
    title: "Deep Work",
    author: "Cal Newport",
    mins: "3 min",
    takeaways: [
      "Eliminate distractions to produce high-value work in less time.",
      "Batch shallow tasks (texts, scrolling) into fixed windows.",
      "End every workday with a clear shutdown routine."
    ]
  },
  {
    id: "bk_obstacle",
    title: "The Obstacle Is the Way",
    author: "Ryan Holiday",
    mins: "2 min",
    takeaways: [
      "Separate what you can control from what you cannot.",
      "Treat setbacks as training reps for discipline and patience.",
      "Action cures anxiety—focus on the very next step."
    ]
  },
  {
    id: "bk_dopamine",
    title: "Dopamine Nation",
    author: "Dr. Anna Lembke",
    mins: "3 min",
    takeaways: [
      "Endless cheap dopamine (reels, junk food) drains baseline drive.",
      "Voluntary friction—exercise, cold water, reading—resets focus.",
      "A 24–72 hour reset from overstimulation restores motivation."
    ]
  }
];

if (!state.user.focusSessions) state.user.focusSessions = 0;
if (!state.user.readBooks) state.user.readBooks = [];

let timerSeconds = 25 * 60;
let timerInterval = null;
let selectedMinutes = 25;

function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const s = String(timerSeconds % 60).padStart(2, "0");
  document.getElementById("timer-display").textContent = `${m}:${s}`;
  document.getElementById("focus-count").textContent = state.user.focusSessions || 0;
}

document.querySelectorAll(".timer-preset").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (timerInterval) return; // Don't switch while running
    selectedMinutes = parseInt(btn.dataset.mins, 10);
    timerSeconds = selectedMinutes * 60;
    document.querySelectorAll(".timer-preset").forEach((b) => {
      b.className = "timer-preset bg-zinc-950 border border-zinc-800 text-xs font-medium py-1.5 rounded-lg text-zinc-400 hover:text-zinc-100";
    });
    btn.className = "timer-preset bg-red-600/20 border border-red-600/40 text-xs font-semibold py-1.5 rounded-lg text-red-400";
    updateTimerDisplay();
  });
});

document.getElementById("timer-start-btn").addEventListener("click", (e) => {
  const btn = e.target;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    btn.textContent = "Resume Focus";
    return;
  }
  btn.textContent = "Pause";
  timerInterval = setInterval(() => {
    timerSeconds -= 1;
    updateTimerDisplay();
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      btn.textContent = "Start Focus";
      timerSeconds = selectedMinutes * 60;
      if (selectedMinutes >= 15) {
        state.user.focusSessions = (state.user.focusSessions || 0) + 1;
        applyXp(30, "Mind", true);
        damageBoss(30);
        state.user.lastLog = `Focus session complete! +30 Mind XP & 30 Boss DMG.`;
        saveState();
        render();
      }
      updateTimerDisplay();
    }
  }, 1000);
});

document.getElementById("timer-reset-btn").addEventListener("click", () => {
  clearInterval(timerInterval);
  timerInterval = null;
  timerSeconds = selectedMinutes * 60;
  document.getElementById("timer-start-btn").textContent = "Start Focus";
  updateTimerDisplay();
});

function renderBooks() {
  const container = document.getElementById("books-list");
  if (!container) return;
  container.innerHTML = "";
  const readList = state.user.readBooks || [];

  BOOK_SUMMARIES.forEach((book) => {
    const isRead = readList.includes(book.id);
    const card = document.createElement("div");
    card.className = "bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-2.5";
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold">${book.title}</h3>
          <p class="text-[11px] text-zinc-400">${book.author} • ${book.mins}</p>
        </div>
        <button data-book="${book.id}" class="read-book-btn text-[11px] font-semibold px-3 py-1 rounded-lg transition ${
          isRead
            ? "bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 cursor-default"
            : "bg-red-600 hover:bg-red-500 text-white"
        }">
          ${isRead ? "Read ✓" : "Claim +15 XP"}
        </button>
      </div>
      <ul class="text-xs text-zinc-300 space-y-1.5 list-disc list-inside">
        ${book.takeaways.map((t) => `<li>${t}</li>`).join("")}
      </ul>
    `;
    const btn = card.querySelector(".read-book-btn");
    if (!isRead) {
      btn.addEventListener("click", () => {
        if (!state.user.readBooks) state.user.readBooks = [];
        state.user.readBooks.push(book.id);
        applyXp(15, "Mind", true);
        damageBoss(15);
        state.user.lastLog = `Read "${book.title}" summary! +15 Mind XP.`;
        saveState();
        render();
        renderBooks();
      });
    }
    container.appendChild(card);
  });
}

updateTimerDisplay();
renderBooks();
