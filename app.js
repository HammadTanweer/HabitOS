const state = {
  user: {
    xp: 0,
    level: 1,
    streak: 0,
    bestStreak: 0,
    hardMode: true,
    rolloverHour: 4,
    lastActiveDate: new Date().toISOString().split("T")[0]
  },
  habits: [
    {
      id: "h1",
      title: "Skincare & Haircare Routine",
      xpReward: 20,
      requiredForStreak: true,
      done: false
    },
    {
      id: "h2",
      title: "Read 20 Pages",
      xpReward: 25,
      requiredForStreak: true,
      done: false
    },
    {
      id: "h3",
      title: "Deep Work / Coding Session",
      xpReward: 35,
      requiredForStreak: false,
      done: false
    }
  ]
};

const xpNeededForLevel = (level) => level * 100;

function formatToday() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short"
  });
}

function render() {
  document.getElementById("today-date").textContent = formatToday();
  document.getElementById("streak-count").textContent = state.user.streak;
  document.getElementById("level-num").textContent = state.user.level;

  const needed = xpNeededForLevel(state.user.level);
  document.getElementById("xp-current").textContent = state.user.xp;
  document.getElementById("xp-needed").textContent = needed;
  const pct = Math.min((state.user.xp / needed) * 100, 100);
  document.getElementById("xp-bar").style.width = `${pct}%`;

  const doneCount = state.habits.filter((h) => h.done).length;
  document.getElementById("progress-text").textContent = `${doneCount}/${state.habits.length} done`;

  const list = document.getElementById("habit-list");
  list.innerHTML = "";

  state.habits.forEach((habit) => {
    const item = document.createElement("label");
    item.className =
      "flex items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 cursor-pointer active:scale-[0.99] transition";

    item.innerHTML = `
      <div class="flex items-center gap-3">
        <input type="checkbox" ${habit.done ? "checked" : ""}
          class="w-5 h-5 accent-red-600 rounded cursor-pointer" />
        <div>
          <p class="text-sm font-medium ${habit.done ? "habit-done" : ""}">${habit.title}</p>
          <p class="text-[11px] text-zinc-500">
            +${habit.xpReward} XP ${habit.requiredForStreak ? "• Required" : "• Bonus"}
          </p>
        </div>
      </div>
    `;

    item.querySelector("input").addEventListener("change", (e) => {
      habit.done = e.target.checked;
      state.user.xp += habit.done ? habit.xpReward : -habit.xpReward;
      if (state.user.xp < 0) state.user.xp = 0;
      render();
    });

    list.appendChild(item);
  });
}

render();