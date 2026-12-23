const STORAGE_KEY = "habitOS_data_v3";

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
    challengeDay: 1,
    lastActiveDate: new Date().toISOString().split("T")[0]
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

// Progressive Overload formula (scales weekly from Week 1 to Week 10 / Day 66)
function getScaledTarget(now, goal, day, decimals = 1) {
  const week = Math.min(Math.floor((day - 1) / 7) + 1, 10);
  const progress = (week - 1) / 9; // 0.0 on Week 1 -> 1.0 on Week 10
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

  const customHabits = preserveCustom
    ? state.habits.filter((h) => !h.isSystem)
    : [];

  const prevDone = {};
  state.habits.forEach((h) => {
    if (h.isSystem) prevDone[h.id] = h.done;
  });

  const systemHabits = [
    {
      id: "sys_sleep",
      isSystem: true,
      title: `Sleep ${sleepTarget}+ Hours`,
      pillar: "Sleep",
      xpReward: 25,
      requiredForStreak: true,
      done: !!prevDone.sys_sleep
    },
    {
      id: "sys_water",
      isSystem: true,
      title: `Drink ${waterTarget}L Water`,
      pillar: "Water",
      xpReward: 20,
      requiredForStreak: true,
      done: !!prevDone.sys_water
    },
    {
      id: "sys_ex",
      isSystem: true,
      title: `${exTarget} min Exercise / Mobility`,
      pillar: "Exercise",
      xpReward: 30,
      requiredForStreak: true,
      done: !!prevDone.sys_ex
    },
    {
      id: "sys_read",
      isSystem: true,
      title: `Read ${readTarget} Pages`,
      pillar: "Mind",
      xpReward: 25,
      requiredForStreak: true,
      done: !!prevDone.sys_read
    },
    {
      id: "sys_screen",
      isSystem: true,
      title: `Screen Time under ${screenTarget} hrs`,
      pillar: "Screen Time",
      xpReward: 20,
      requiredForStreak: false,
      done: !!prevDone.sys_screen
    },
    {
      id: "sys_hygiene",
      isSystem: true,
      title: "Skincare & Haircare Routine",
      pillar: "Hygiene",
      xpReward: 20,
      requiredForStreak: true,
      done: !!prevDone.sys_hygiene
    }
  ];

  state.habits = [...systemHabits, ...customHabits];
}

function applyXp(amount, pillar) {
  state.user.xp += amount;
  state.user.coins = Math.max(0, state.user.coins + Math.round(amount / 2));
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

  // Show onboarding modal if not completed yet
  const modal = document.getElementById("onboarding-modal");
  modal.classList.toggle("hidden", state.user.onboardingDone);
}

// Quiz Submission
document.getElementById("quiz-form").addEventListener("submit", (e) => {
  e.preventDefault();
  state.plan = {
    water: {
      now: parseFloat(document.getElementById("q-water-now").value) || 1.5,
      goal: parseFloat(document.getElementById("q-water-goal").value) || 3.0
    },
    sleep: {
      now: parseFloat(document.getElementById("q-sleep-now").value) || 6,
      goal: parseFloat(document.getElementById("q-sleep-goal").value) || 8
    },
    exercise: {
      now: parseFloat(document.getElementById("q-ex-now").value) || 15,
      goal: parseFloat(document.getElementById("q-ex-goal").value) || 45
    },
    read: {
      now: parseFloat(document.getElementById("q-read-now").value) || 5,
      goal: parseFloat(document.getElementById("q-read-goal").value) || 25
    },
    screen: {
      now: parseFloat(document.getElementById("q-screen-now").value) || 5,
      goal: parseFloat(document.getElementById("q-screen-goal").value) || 2
    }
  };
  state.user.onboardingDone = true;
  generateScaledQuests(true);
  saveState();
  render();
});

// Retake Quiz & Simulate +7 Days buttons in Progress tab
document.getElementById("retake-quiz-btn").addEventListener("click", () => {
  state.user.onboardingDone = false;
  saveState();
  render();
});

document.getElementById("sim-week-btn").addEventListener("click", () => {
  state.user.challengeDay = Math.min(66, (state.user.challengeDay || 1) + 7);
  generateScaledQuests(true);
  saveState();
  render();
});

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
    isSystem: false,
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
