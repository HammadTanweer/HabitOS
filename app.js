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
