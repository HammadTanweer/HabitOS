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
// ==========================================
// DAY 6: HEALTH & MIND TAB
// ==========================================
const WORKOUTS = [
  { id: "w_push1", name: "Push-Ups", sets: "3 × 15 reps", group: "Push" },
  { id: "w_push2", name: "Pike Push-Ups", sets: "3 × 10 reps", group: "Push" },
  { id: "w_pull1", name: "Inverted / Doorway Rows", sets: "3 × 12 reps", group: "Pull" },
  { id: "w_pull2", name: "Superman Holds", sets: "3 × 30 sec", group: "Pull" },
  { id: "w_leg1", name: "Bodyweight Squats", sets: "3 × 20 reps", group: "Legs" },
  { id: "w_leg2", name: "Walking Lunges", sets: "3 × 12 / leg", group: "Legs" },
  { id: "w_core1", name: "Plank", sets: "3 × 45 sec", group: "Core" },
  { id: "w_core2", name: "Dead Bugs", sets: "3 × 12 reps", group: "Core" }
];

if (state.user.waterLogged === undefined) state.user.waterLogged = 0;
if (!state.user.meals) state.user.meals = [];
if (!state.user.completedWorkouts) state.user.completedWorkouts = [];
if (!state.user.journalEntries) state.user.journalEntries = [];

let activeMuscleFilter = "All";

// --- Hydration ---
function renderHydration() {
  const target = getScaledTarget(
    state.plan.water.now,
    state.plan.water.goal,
    state.user.challengeDay || 1,
    1
  );
  const logged = Math.round((state.user.waterLogged || 0) * 100) / 100;
  document.getElementById("water-logged").textContent = logged;
  document.getElementById("water-target").textContent = target;
  document.getElementById("water-bar").style.width = `${Math.min(100, (logged / target) * 100)}%`;
}

document.querySelectorAll(".water-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const add = parseFloat(btn.dataset.water);
    state.user.waterLogged = Math.round(((state.user.waterLogged || 0) + add) * 100) / 100;
    const target = getScaledTarget(state.plan.water.now, state.plan.water.goal, state.user.challengeDay || 1, 1);
    if (state.user.waterLogged >= target) {
      const waterQuest = state.habits.find((h) => h.id === "sys_water");
      if (waterQuest && !waterQuest.done) {
        waterQuest.done = true;
        applyXp(waterQuest.xpReward, "Water");
        damageBoss(waterQuest.xpReward);
        state.user.lastLog = "Daily water goal hit! Water quest auto-completed.";
      }
    }
    saveState();
    render();
    renderHydration();
  });
});

document.getElementById("water-reset-btn").addEventListener("click", () => {
  state.user.waterLogged = 0;
  saveState();
  renderHydration();
});

// --- Meals ---
function renderMeals() {
  const list = document.getElementById("meal-list");
  list.innerHTML = "";
  let total = 0;
  (state.user.meals || []).forEach((m, idx) => {
    total += m.cal;
    const row = document.createElement("div");
    row.className = "flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs";
    row.innerHTML = `
      <span>${m.name}</span>
      <div class="flex items-center gap-2">
        <span class="text-amber-400">${m.cal} kcal</span>
        <button class="text-zinc-600 hover:text-red-500">✕</button>
      </div>
    `;
    row.querySelector("button").addEventListener("click", () => {
      state.user.meals.splice(idx, 1);
      saveState();
      renderMeals();
    });
    list.appendChild(row);
  });
  document.getElementById("cal-total").textContent = total;
}

document.getElementById("add-meal-btn").addEventListener("click", () => {
  const name = document.getElementById("meal-name").value.trim();
  const cal = parseInt(document.getElementById("meal-cal").value, 10) || 0;
  if (!name) return;
  if (!state.user.meals) state.user.meals = [];
  state.user.meals.push({ name, cal });
  document.getElementById("meal-name").value = "";
  document.getElementById("meal-cal").value = "";
  saveState();
  renderMeals();
});

// --- Workout Logger ---
function renderWorkouts() {
  const list = document.getElementById("workout-list");
  list.innerHTML = "";
  const doneList = state.user.completedWorkouts || [];
  const filtered = activeMuscleFilter === "All"
    ? WORKOUTS
    : WORKOUTS.filter((w) => w.group === activeMuscleFilter);

  filtered.forEach((w) => {
    const isDone = doneList.includes(w.id);
    const row = document.createElement("div");
    row.className = "flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5";
    row.innerHTML = `
      <div>
        <p class="text-xs font-semibold ${isDone ? "line-through text-zinc-500" : ""}">${w.name}</p>
        <p class="text-[10px] text-zinc-500">${w.group} • ${w.sets}</p>
      </div>
      <button class="text-[11px] font-semibold px-3 py-1 rounded-lg transition ${
        isDone
          ? "bg-emerald-600/20 text-emerald-400 border border-emerald-600/30"
          : "bg-red-600 hover:bg-red-500 text-white"
      }">${isDone ? "Done ✓" : "Log"}</button>
    `;
    if (!isDone) {
      row.querySelector("button").addEventListener("click", () => {
        if (!state.user.completedWorkouts) state.user.completedWorkouts = [];
        state.user.completedWorkouts.push(w.id);
        applyXp(25, "Exercise", true);
        damageBoss(25);
        state.user.lastLog = `Logged ${w.name}! +25 Exercise XP.`;
        saveState();
        render();
        renderWorkouts();
      });
    }
    list.appendChild(row);
  });
}

document.querySelectorAll(".muscle-filter").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMuscleFilter = btn.dataset.group;
    document.querySelectorAll(".muscle-filter").forEach((b) => {
      b.className = "muscle-filter bg-zinc-950 border border-zinc-800 text-zinc-400 text-[11px] font-medium px-2.5 py-1 rounded-lg";
    });
    btn.className = "muscle-filter bg-red-600/20 border border-red-600/40 text-red-400 text-[11px] font-semibold px-2.5 py-1 rounded-lg";
    renderWorkouts();
  });
});

// --- Box Breathing Timer ---
let breathTimer = null;
const PHASES = ["Inhale", "Hold", "Exhale", "Hold"];
document.getElementById("breath-start-btn").addEventListener("click", (e) => {
  const btn = e.target;
  if (breathTimer) {
    clearInterval(breathTimer);
    breathTimer = null;
    btn.textContent = "Start Breathing Session";
    document.getElementById("breath-phase").textContent = "Ready";
    document.getElementById("breath-count").textContent = "4";
    return;
  }

  let phaseIdx = 0;
  let secLeft = 4;
  let cycles = 0;
  btn.textContent = "Stop";
  document.getElementById("breath-phase").textContent = PHASES[phaseIdx];
  document.getElementById("breath-count").textContent = secLeft;
  document.getElementById("breath-cycles").textContent = cycles;

  breathTimer = setInterval(() => {
    secLeft -= 1;
    if (secLeft <= 0) {
      phaseIdx += 1;
      if (phaseIdx >= PHASES.length) {
        phaseIdx = 0;
        cycles += 1;
        document.getElementById("breath-cycles").textContent = cycles;
        if (cycles >= 3) {
          clearInterval(breathTimer);
          breathTimer = null;
          btn.textContent = "Start Breathing Session";
          document.getElementById("breath-phase").textContent = "Complete! +15 XP";
          applyXp(15, "Mind", true);
          saveState();
          render();
          return;
        }
      }
      secLeft = 4;
      document.getElementById("breath-phase").textContent = PHASES[phaseIdx];
    }
    document.getElementById("breath-count").textContent = secLeft;
  }, 1000);
});

// --- Daily Journal ---
function renderJournal() {
  const container = document.getElementById("journal-entries");
  container.innerHTML = "";
  (state.user.journalEntries || []).slice().reverse().forEach((entry) => {
    const card = document.createElement("div");
    card.className = "bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-xs flex flex-col gap-1";
    card.innerHTML = `
      <span class="text-[10px] text-zinc-500">${entry.date}</span>
      <p class="text-zinc-300">${entry.text}</p>
    `;
    container.appendChild(card);
  });
}

document.getElementById("save-journal-btn").addEventListener("click", () => {
  const input = document.getElementById("journal-input");
  const text = input.value.trim();
  if (!text) return;
  if (!state.user.journalEntries) state.user.journalEntries = [];
  state.user.journalEntries.push({
    date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    text
  });
  input.value = "";
  applyXp(20, "Mind", true);
  damageBoss(20);
  state.user.lastLog = "Journal saved! +20 Mind XP.";
  saveState();
  render();
  renderJournal();
});

renderHydration();
renderMeals();
renderWorkouts();
renderJournal();
// ==========================================
// DAY 7: HEATMAP, RANKS, MANTRAS, BACKUP & PWA
// ==========================================
const RANK_TIERS = [
  { name: "E-Rank", minLevel: 1 },
  { name: "D-Rank", minLevel: 4 },
  { name: "C-Rank", minLevel: 7 },
  { name: "B-Rank", minLevel: 12 },
  { name: "A-Rank", minLevel: 18 },
  { name: "S-Rank", minLevel: 25 }
];

const MANTRAS = [
  { theme: "Discipline", unlockLevel: 1, quote: "You don't need motivation. You need a system and a deadline." },
  { theme: "Focus", unlockLevel: 2, quote: "Guard your attention like currency. Every scroll has a price." },
  { theme: "Strength", unlockLevel: 4, quote: "Hard choices today build an easy life tomorrow." },
  { theme: "Confidence", unlockLevel: 7, quote: "Self-respect is built by keeping the small promises you make to yourself." },
  { theme: "Wisdom", unlockLevel: 12, quote: "Consistency beats intensity every single time." }
];

function renderHeatmap() {
  const grid = document.getElementById("heatmap-grid");
  if (!grid) return;
  grid.innerHTML = "";
  const currentDay = state.user.challengeDay || 1;
  let cleared = 0;

  for (let i = 1; i <= 66; i++) {
    const cell = document.createElement("div");
    let colorClass = "bg-zinc-800/70";
    if (i < currentDay) {
      colorClass = "bg-emerald-500/80";
      cleared++;
    } else if (i === currentDay) {
      colorClass = "bg-red-500 ring-2 ring-red-400/50";
    }
    cell.className = `aspect-square rounded-sm ${colorClass}`;
    cell.title = `Day ${i}`;
    grid.appendChild(cell);
  }
  document.getElementById("heatmap-summary").textContent = `${cleared} / 66 cleared`;
}

function renderRankLadder() {
  const ladder = document.getElementById("rank-ladder");
  if (!ladder) return;
  ladder.innerHTML = "";
  const lvl = state.user.level || 1;
  const activeRank = getRank(lvl);

  RANK_TIERS.forEach((tier) => {
    const isCurrent = tier.name === activeRank;
    const isUnlocked = lvl >= tier.minLevel;
    const card = document.createElement("div");
    card.className = `rounded-xl p-2 text-center border text-xs ${
      isCurrent
        ? "bg-red-600/20 border-red-500 text-red-400 font-bold"
        : isUnlocked
          ? "bg-zinc-950 border-zinc-700 text-zinc-200"
          : "bg-zinc-950 border-zinc-800/60 text-zinc-600"
    }`;
    card.innerHTML = `
      <p>${tier.name}</p>
      <p class="text-[9px] mt-0.5">Lv.${tier.minLevel}+</p>
    `;
    ladder.appendChild(card);
  });
}

function renderMantras() {
  const container = document.getElementById("mantra-cards");
  if (!container) return;
  container.innerHTML = "";
  const lvl = state.user.level || 1;

  MANTRAS.forEach((m) => {
    const unlocked = lvl >= m.unlockLevel;
    const card = document.createElement("div");
    card.className = `rounded-xl p-3 border text-xs ${
      unlocked
        ? "bg-zinc-950 border-zinc-800 text-zinc-200"
        : "bg-zinc-950/50 border-zinc-800/50 text-zinc-600"
    }`;
    card.innerHTML = `
      <div class="flex items-center justify-between mb-1">
        <span class="font-bold uppercase tracking-wider text-[10px] ${unlocked ? "text-red-400" : "text-zinc-600"}">${m.theme}</span>
        <span class="text-[10px]">${unlocked ? "Unlocked" : `Lv.${m.unlockLevel}`}</span>
      </div>
      <p class="italic">${unlocked ? `"${m.quote}"` : "Reach the required level to reveal this mantra."}</p>
    `;
    container.appendChild(card);
  });
}

// Export JSON
document.getElementById("export-btn")?.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `HabitOS-backup-${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

// Import JSON
document.getElementById("import-input")?.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (imported.user && imported.habits) {
        state = imported;
        saveState();
        render();
        renderHydration();
        renderMeals();
        renderWorkouts();
        renderJournal();
        renderBooks();
        renderHeatmap();
        renderRankLadder();
        renderMantras();
        state.user.lastLog = "Backup restored successfully!";
        document.getElementById("system-log").textContent = state.user.lastLog;
      }
    } catch {
      alert("Invalid backup file.");
    }
  };
  reader.readAsText(file);
});

// Register Service Worker for Offline PWA
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

renderHeatmap();
renderRankLadder();
renderMantras();
