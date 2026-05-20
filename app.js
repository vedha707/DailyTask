const STORAGE_KEY = "daily-productivity-tasks-v1";

const state = {
  data: loadData(),
  selectedDate: toDateKey(new Date()),
  filter: "all"
};

const els = {
  taskDate: document.querySelector("#taskDate"),
  prevDay: document.querySelector("#prevDay"),
  nextDay: document.querySelector("#nextDay"),
  taskForm: document.querySelector("#taskForm"),
  taskTitle: document.querySelector("#taskTitle"),
  taskPriority: document.querySelector("#taskPriority"),
  taskMinutes: document.querySelector("#taskMinutes"),
  taskList: document.querySelector("#taskList"),
  taskTemplate: document.querySelector("#taskTemplate"),
  emptyState: document.querySelector("#emptyState"),
  productivityScore: document.querySelector("#productivityScore"),
  scoreBar: document.querySelector("#scoreBar"),
  completedCount: document.querySelector("#completedCount"),
  completionNote: document.querySelector("#completionNote"),
  focusTime: document.querySelector("#focusTime"),
  priorityWins: document.querySelector("#priorityWins"),
  dayLabel: document.querySelector("#dayLabel"),
  daySubtext: document.querySelector("#daySubtext"),
  clearCompleted: document.querySelector("#clearCompleted"),
  exportData: document.querySelector("#exportData"),
  importData: document.querySelector("#importData"),
  weekChart: document.querySelector("#weekChart"),
  dailyNote: document.querySelector("#dailyNote"),
  filterButtons: document.querySelectorAll(".filter-button")
};

els.taskDate.value = state.selectedDate;

els.taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = els.taskTitle.value.trim();

  if (!title) {
    els.taskTitle.focus();
    return;
  }

  const task = {
    id: crypto.randomUUID(),
    title,
    priority: els.taskPriority.value,
    minutes: clamp(Number(els.taskMinutes.value) || 30, 5, 480),
    done: false,
    createdAt: new Date().toISOString()
  };

  getDay(state.selectedDate).tasks.push(task);
  els.taskTitle.value = "";
  els.taskTitle.focus();
  saveAndRender();
});

els.taskList.addEventListener("change", (event) => {
  if (!event.target.matches('input[type="checkbox"]')) return;
  const item = event.target.closest(".task-item");
  const task = findTask(item.dataset.id);

  if (task) {
    task.done = event.target.checked;
    task.completedAt = task.done ? new Date().toISOString() : null;
    saveAndRender();
  }
});

els.taskList.addEventListener("click", (event) => {
  if (!event.target.matches(".delete-button")) return;
  const id = event.target.closest(".task-item").dataset.id;
  const day = getDay(state.selectedDate);
  day.tasks = day.tasks.filter((task) => task.id !== id);
  saveAndRender();
});

els.taskDate.addEventListener("change", () => {
  state.selectedDate = els.taskDate.value || toDateKey(new Date());
  render();
});

els.prevDay.addEventListener("click", () => moveDay(-1));
els.nextDay.addEventListener("click", () => moveDay(1));

els.filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.filter = button.dataset.filter;
    renderTasks();
  });
});

els.clearCompleted.addEventListener("click", () => {
  const day = getDay(state.selectedDate);
  day.tasks = day.tasks.filter((task) => !task.done);
  saveAndRender();
});

els.dailyNote.addEventListener("input", () => {
  getDay(state.selectedDate).note = els.dailyNote.value;
  saveData();
});

els.exportData.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `daily-productivity-${state.selectedDate}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
});

els.importData.addEventListener("change", async () => {
  const [file] = els.importData.files;
  if (!file) return;

  try {
    const incoming = JSON.parse(await file.text());
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      throw new Error("Invalid file");
    }
    state.data = incoming;
    saveAndRender();
  } catch {
    alert("That file does not look like exported productivity data.");
  } finally {
    els.importData.value = "";
  }
});

function render() {
  els.taskDate.value = state.selectedDate;
  renderHeader();
  renderTasks();
  renderMetrics();
  renderWeek();
  els.dailyNote.value = getDay(state.selectedDate).note || "";
}

function renderHeader() {
  const date = fromDateKey(state.selectedDate);
  const today = toDateKey(new Date());
  const yesterday = toDateKey(addDays(new Date(), -1));
  const tomorrow = toDateKey(addDays(new Date(), 1));

  let label = formatDate(date, { weekday: "long", month: "short", day: "numeric" });
  if (state.selectedDate === today) label = "Today";
  if (state.selectedDate === yesterday) label = "Yesterday";
  if (state.selectedDate === tomorrow) label = "Tomorrow";

  els.dayLabel.textContent = label;
  els.daySubtext.textContent = formatDate(date, { year: "numeric", month: "long", day: "numeric" });
}

function renderTasks() {
  const day = getDay(state.selectedDate);
  const visibleTasks = day.tasks.filter((task) => {
    if (state.filter === "open") return !task.done;
    if (state.filter === "done") return task.done;
    return true;
  });

  els.filterButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === state.filter);
  });

  els.taskList.innerHTML = "";
  visibleTasks.forEach((task) => {
    const node = els.taskTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = task.id;
    node.classList.toggle("done", task.done);
    node.querySelector('input[type="checkbox"]').checked = task.done;
    node.querySelector(".task-main strong").textContent = task.title;
    node.querySelector(".task-meta").innerHTML = `
      <span class="pill ${task.priority}">${task.priority}</span>
      <span>${task.minutes} min</span>
    `;
    els.taskList.append(node);
  });

  els.emptyState.style.display = visibleTasks.length ? "none" : "flex";
}

function renderMetrics() {
  const tasks = getDay(state.selectedDate).tasks;
  const total = tasks.length;
  const done = tasks.filter((task) => task.done);
  const score = total ? Math.round((done.length / total) * 100) : 0;
  const focusMinutes = done.reduce((sum, task) => sum + Number(task.minutes || 0), 0);
  const highDone = done.filter((task) => task.priority === "high").length;

  els.productivityScore.textContent = `${score}%`;
  els.scoreBar.style.width = `${score}%`;
  els.completedCount.textContent = `${done.length} / ${total}`;
  els.completionNote.textContent = total ? `${total - done.length} task${total - done.length === 1 ? "" : "s"} left` : "Add your first task";
  els.focusTime.textContent = formatMinutes(focusMinutes);
  els.priorityWins.textContent = highDone;
}

function renderWeek() {
  const today = fromDateKey(state.selectedDate);
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
  els.weekChart.innerHTML = "";

  days.forEach((date) => {
    const key = toDateKey(date);
    const tasks = getDay(key).tasks;
    const doneCount = tasks.filter((task) => task.done).length;
    const score = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
    const bar = document.createElement("div");
    bar.className = "day-bar";
    bar.title = `${formatDate(date, { weekday: "long" })}: ${score}%`;
    bar.innerHTML = `
      <div class="bar-fill" style="height: ${Math.max(score, tasks.length ? 8 : 3)}%"></div>
      <span>${formatDate(date, { weekday: "short" }).slice(0, 1)}</span>
    `;
    els.weekChart.append(bar);
  });
}

function moveDay(offset) {
  state.selectedDate = toDateKey(addDays(fromDateKey(state.selectedDate), offset));
  render();
}

function getDay(key) {
  if (!state.data[key]) {
    state.data[key] = { tasks: [], note: "" };
  }
  if (!Array.isArray(state.data[key].tasks)) {
    state.data[key].tasks = [];
  }
  return state.data[key];
}

function findTask(id) {
  return getDay(state.selectedDate).tasks.find((task) => task.id === id);
}

function saveAndRender() {
  saveData();
  render();
}

function loadData() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
}

function toDateKey(date) {
  const value = new Date(date);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date, amount) {
  const value = new Date(date);
  value.setDate(value.getDate() + amount);
  return value;
}

function formatDate(date, options) {
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

render();
