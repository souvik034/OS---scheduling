const PROCESS_COLORS = [
  "#2563eb",
  "#0f8f7e",
  "#d65f2d",
  "#7c3aed",
  "#be123c",
  "#047857",
  "#b45309",
  "#0891b2",
  "#4f46e5",
  "#ca8a04",
  "#db2777",
  "#16a34a",
];

const SAMPLE_PROCESSES = [
  { id: "p1", name: "P1", arrival: 0, burst: 7, priority: 2, color: PROCESS_COLORS[0] },
  { id: "p2", name: "P2", arrival: 2, burst: 4, priority: 1, color: PROCESS_COLORS[1] },
  { id: "p3", name: "P3", arrival: 4, burst: 1, priority: 3, color: PROCESS_COLORS[2] },
  { id: "p4", name: "P4", arrival: 5, burst: 4, priority: 2, color: PROCESS_COLORS[3] },
  { id: "p5", name: "P5", arrival: 6, burst: 6, priority: 1, color: PROCESS_COLORS[4] },
];

const ui = {};
let processes = cloneProcesses(SAMPLE_PROCESSES);
let latestResult = null;
const THEME_KEY = "cpu-scheduling-theme";

function cloneProcesses(source) {
  return source.map((process) => ({ ...process }));
}

function numericPart(id) {
  const match = String(id).match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function makeProcess(index) {
  return {
    id: `p${index}`,
    name: `P${index}`,
    arrival: Math.max(0, index - 1),
    burst: 2 + ((index * 2) % 6),
    priority: 1 + (index % 4),
    color: PROCESS_COLORS[(index - 1) % PROCESS_COLORS.length],
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeName(name, fallback) {
  const cleaned = String(name || "").trim();
  return cleaned || fallback;
}

function sanitizeProcesses(inputProcesses) {
  return inputProcesses.map((process, index) => ({
    ...process,
    id: process.id || `p${index + 1}`,
    name: normalizeName(process.name, `P${index + 1}`),
    arrival: Math.max(0, Number(process.arrival) || 0),
    burst: Math.max(1, Number(process.burst) || 1),
    priority: Math.max(1, Number(process.priority) || 1),
    color: process.color || PROCESS_COLORS[index % PROCESS_COLORS.length],
    order: index,
  }));
}

function pushSegment(timeline, pid, start, end) {
  if (end <= start) return;
  const last = timeline[timeline.length - 1];
  if (last && last.pid === pid && last.end === start) {
    last.end = end;
    return;
  }
  timeline.push({
    pid,
    start,
    end,
    duration: end - start,
    type: pid === "IDLE" ? "idle" : "process",
  });
}

function byArrivalThenOrder(a, b) {
  return a.arrival - b.arrival || a.order - b.order;
}

function scheduleFCFS(inputProcesses) {
  const jobs = [...inputProcesses].sort(byArrivalThenOrder);
  const timeline = [];
  let time = 0;

  jobs.forEach((job) => {
    if (time < job.arrival) {
      pushSegment(timeline, "IDLE", time, job.arrival);
      time = job.arrival;
    }
    pushSegment(timeline, job.id, time, time + job.burst);
    time += job.burst;
  });

  return timeline;
}

function scheduleSJF(inputProcesses) {
  const jobs = inputProcesses.map((job) => ({ ...job, done: false }));
  const timeline = [];
  let completed = 0;
  let time = 0;

  while (completed < jobs.length) {
    const available = jobs
      .filter((job) => !job.done && job.arrival <= time)
      .sort(
        (a, b) =>
          a.burst - b.burst ||
          a.arrival - b.arrival ||
          a.priority - b.priority ||
          a.order - b.order,
      );

    if (!available.length) {
      const nextArrival = Math.min(...jobs.filter((job) => !job.done).map((job) => job.arrival));
      pushSegment(timeline, "IDLE", time, nextArrival);
      time = nextArrival;
      continue;
    }

    const job = available[0];
    pushSegment(timeline, job.id, time, time + job.burst);
    time += job.burst;
    job.done = true;
    completed += 1;
  }

  return timeline;
}

function schedulePriority(inputProcesses) {
  const jobs = inputProcesses.map((job) => ({ ...job, done: false }));
  const timeline = [];
  let completed = 0;
  let time = 0;

  while (completed < jobs.length) {
    const available = jobs
      .filter((job) => !job.done && job.arrival <= time)
      .sort(
        (a, b) =>
          a.priority - b.priority ||
          a.arrival - b.arrival ||
          a.burst - b.burst ||
          a.order - b.order,
      );

    if (!available.length) {
      const nextArrival = Math.min(...jobs.filter((job) => !job.done).map((job) => job.arrival));
      pushSegment(timeline, "IDLE", time, nextArrival);
      time = nextArrival;
      continue;
    }

    const job = available[0];
    pushSegment(timeline, job.id, time, time + job.burst);
    time += job.burst;
    job.done = true;
    completed += 1;
  }

  return timeline;
}

function scheduleSRTF(inputProcesses) {
  const jobs = inputProcesses.map((job) => ({ ...job, remaining: job.burst }));
  const timeline = [];
  let completed = 0;
  let time = 0;

  while (completed < jobs.length) {
    const available = jobs
      .filter((job) => job.remaining > 0 && job.arrival <= time)
      .sort(
        (a, b) =>
          a.remaining - b.remaining ||
          a.arrival - b.arrival ||
          a.priority - b.priority ||
          a.order - b.order,
      );

    if (!available.length) {
      const nextArrival = Math.min(
        ...jobs.filter((job) => job.remaining > 0).map((job) => job.arrival),
      );
      pushSegment(timeline, "IDLE", time, nextArrival);
      time = nextArrival;
      continue;
    }

    const job = available[0];
    pushSegment(timeline, job.id, time, time + 1);
    job.remaining -= 1;
    time += 1;

    if (job.remaining === 0) completed += 1;
  }

  return timeline;
}

function scheduleRoundRobin(inputProcesses, quantum) {
  const jobs = inputProcesses.map((job) => ({ ...job, remaining: job.burst }));
  const arrivals = [...jobs].sort(byArrivalThenOrder);
  const queue = [];
  const timeline = [];
  let arrivalIndex = 0;
  let completed = 0;
  let time = 0;

  const enqueueArrivals = (untilTime) => {
    while (arrivalIndex < arrivals.length && arrivals[arrivalIndex].arrival <= untilTime) {
      queue.push(arrivals[arrivalIndex]);
      arrivalIndex += 1;
    }
  };

  while (completed < jobs.length) {
    enqueueArrivals(time);

    if (!queue.length) {
      const nextArrival = arrivals[arrivalIndex].arrival;
      pushSegment(timeline, "IDLE", time, nextArrival);
      time = nextArrival;
      enqueueArrivals(time);
    }

    const job = queue.shift();
    const runFor = Math.min(quantum, job.remaining);
    pushSegment(timeline, job.id, time, time + runFor);
    time += runFor;
    job.remaining -= runFor;

    enqueueArrivals(time);

    if (job.remaining > 0) {
      queue.push(job);
    } else {
      completed += 1;
    }
  }

  return timeline;
}

function buildMetrics(inputProcesses, timeline) {
  const processMap = new Map(inputProcesses.map((process) => [process.id, process]));
  const rows = inputProcesses.map((process) => ({
    ...process,
    firstStart: null,
    completion: 0,
    executed: 0,
  }));
  const rowMap = new Map(rows.map((row) => [row.id, row]));

  timeline.forEach((segment) => {
    if (segment.pid === "IDLE") return;
    const row = rowMap.get(segment.pid);
    if (!row) return;
    if (row.firstStart === null) row.firstStart = segment.start;
    row.completion = Math.max(row.completion, segment.end);
    row.executed += segment.end - segment.start;
  });

  rows.forEach((row) => {
    row.turnaround = row.completion - row.arrival;
    row.waiting = row.turnaround - row.burst;
    row.response = row.firstStart === null ? 0 : row.firstStart - row.arrival;
  });

  const totalTime = timeline.length ? timeline[timeline.length - 1].end : 0;
  const busyTime = timeline
    .filter((segment) => segment.pid !== "IDLE")
    .reduce((sum, segment) => sum + segment.end - segment.start, 0);
  const idleTime = totalTime - busyTime;
  const average = (key) => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  let contextSwitches = 0;
  let previousPid = null;

  timeline.forEach((segment) => {
    if (segment.pid === "IDLE") return;
    if (previousPid && previousPid !== segment.pid) contextSwitches += 1;
    previousPid = segment.pid;
  });

  return {
    rows,
    processMap,
    totalTime,
    busyTime,
    idleTime,
    averageWaiting: average("waiting"),
    averageTurnaround: average("turnaround"),
    averageResponse: average("response"),
    cpuUtilization: totalTime ? (busyTime / totalTime) * 100 : 0,
    throughput: totalTime ? rows.length / totalTime : 0,
    contextSwitches,
  };
}

function scheduleProcesses(inputProcesses, algorithm, quantum = 2) {
  const cleanProcesses = sanitizeProcesses(inputProcesses);
  const safeQuantum = Math.max(1, Number(quantum) || 1);
  let timeline;

  switch (algorithm) {
    case "sjf":
      timeline = scheduleSJF(cleanProcesses);
      break;
    case "srtf":
      timeline = scheduleSRTF(cleanProcesses);
      break;
    case "priority":
      timeline = schedulePriority(cleanProcesses);
      break;
    case "rr":
      timeline = scheduleRoundRobin(cleanProcesses, safeQuantum);
      break;
    case "fcfs":
    default:
      timeline = scheduleFCFS(cleanProcesses);
      break;
  }

  timeline.forEach((segment) => {
    segment.duration = segment.end - segment.start;
  });

  return {
    algorithm,
    quantum: safeQuantum,
    processes: cleanProcesses,
    timeline,
    metrics: buildMetrics(cleanProcesses, timeline),
  };
}

function init() {
  ui.themeToggle = document.getElementById("themeToggle");
  ui.themeLabel = document.getElementById("themeLabel");
  ui.algorithmSelect = document.getElementById("algorithmSelect");
  ui.processCount = document.getElementById("processCount");
  ui.quantumField = document.getElementById("quantumField");
  ui.timeQuantum = document.getElementById("timeQuantum");
  ui.applyCountButton = document.getElementById("applyCountButton");
  ui.sampleButton = document.getElementById("sampleButton");
  ui.runButton = document.getElementById("runButton");
  ui.addProcessButton = document.getElementById("addProcessButton");
  ui.processTableBody = document.getElementById("processTableBody");
  ui.metricsGrid = document.getElementById("metricsGrid");
  ui.ganttTrack = document.getElementById("ganttTrack");
  ui.ganttAxis = document.getElementById("ganttAxis");
  ui.timelineDiagram = document.getElementById("timelineDiagram");
  ui.resultsTableBody = document.getElementById("resultsTableBody");
  ui.statusPill = document.getElementById("statusPill");

  applySavedTheme();
  bindEvents();
  renderProcessTable();
  toggleQuantumField();
  runScheduler();
}

function bindEvents() {
  ui.themeToggle.addEventListener("click", toggleTheme);

  ui.algorithmSelect.addEventListener("change", () => {
    toggleQuantumField();
    runScheduler();
  });

  ui.timeQuantum.addEventListener("input", runScheduler);
  ui.runButton.addEventListener("click", runScheduler);
  ui.applyCountButton.addEventListener("click", applyProcessCount);
  ui.sampleButton.addEventListener("click", loadSample);
  ui.addProcessButton.addEventListener("click", addProcess);

  ui.processCount.addEventListener("keydown", (event) => {
    if (event.key === "Enter") applyProcessCount();
  });

  ui.processTableBody.addEventListener("input", (event) => {
    const input = event.target.closest("input[data-id]");
    if (!input) return;
    const process = processes.find((item) => item.id === input.dataset.id);
    if (!process) return;
    if (input.dataset.field === "name") {
      process.name = input.value.slice(0, 24);
    } else {
      process[input.dataset.field] = Number(input.value);
    }
    runScheduler();
  });

  ui.processTableBody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-delete-id]");
    if (!button) return;
    if (processes.length === 1) return;
    processes = processes.filter((process) => process.id !== button.dataset.deleteId);
    ui.processCount.value = processes.length;
    renderProcessTable();
    runScheduler();
  });
}

function applySavedTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const useDark = savedTheme ? savedTheme === "dark" : prefersDark;
  document.body.classList.toggle("dark-mode", useDark);
  syncThemeButton();
}

function toggleTheme() {
  const useDark = !document.body.classList.contains("dark-mode");
  document.body.classList.toggle("dark-mode", useDark);
  localStorage.setItem(THEME_KEY, useDark ? "dark" : "light");
  syncThemeButton();
}

function syncThemeButton() {
  const useDark = document.body.classList.contains("dark-mode");
  ui.themeToggle.setAttribute("aria-pressed", String(useDark));
  ui.themeLabel.textContent = useDark ? "Light mode" : "Dark mode";
}

function toggleQuantumField() {
  const isRoundRobin = ui.algorithmSelect.value === "rr";
  ui.quantumField.classList.toggle("is-hidden", !isRoundRobin);
}

function applyProcessCount() {
  const desiredCount = Math.min(12, Math.max(1, Number(ui.processCount.value) || 1));

  while (processes.length < desiredCount) {
    const nextIndex = processes.reduce((max, process) => Math.max(max, numericPart(process.id)), 0) + 1;
    processes.push(makeProcess(nextIndex));
  }

  while (processes.length > desiredCount) {
    processes.pop();
  }

  ui.processCount.value = desiredCount;
  renderProcessTable();
  runScheduler();
}

function addProcess() {
  if (processes.length >= 12) return;
  const nextIndex = processes.reduce((max, process) => Math.max(max, numericPart(process.id)), 0) + 1;
  processes.push(makeProcess(nextIndex));
  ui.processCount.value = processes.length;
  renderProcessTable();
  runScheduler();
}

function loadSample() {
  processes = cloneProcesses(SAMPLE_PROCESSES);
  ui.processCount.value = processes.length;
  ui.timeQuantum.value = 2;
  renderProcessTable();
  runScheduler();
}

function renderProcessTable() {
  ui.processTableBody.innerHTML = processes
    .map((process, index) => {
      const safeName = escapeHtml(normalizeName(process.name, `P${index + 1}`));
      return `
        <tr>
          <td>
            <label class="process-name-field">
              <span class="swatch" style="background:${process.color}"></span>
              <input data-id="${process.id}" data-field="name" type="text" maxlength="24" value="${safeName}" aria-label="${safeName} name" />
            </label>
          </td>
          <td>
            <input data-id="${process.id}" data-field="arrival" type="number" min="0" value="${process.arrival}" aria-label="${safeName} arrival time" />
          </td>
          <td>
            <input data-id="${process.id}" data-field="burst" type="number" min="1" value="${process.burst}" aria-label="${safeName} burst time" />
          </td>
          <td>
            <input data-id="${process.id}" data-field="priority" type="number" min="1" value="${process.priority}" aria-label="${safeName} priority" />
          </td>
          <td>
            <button class="button danger" type="button" data-delete-id="${process.id}" aria-label="Delete ${safeName}">X</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function runScheduler() {
  latestResult = scheduleProcesses(
    processes,
    ui.algorithmSelect.value,
    Number(ui.timeQuantum.value) || 1,
  );
  ui.statusPill.textContent = `${algorithmLabel(latestResult.algorithm)} ready`;
  renderAll();
}

function renderAll() {
  renderMetrics();
  renderGantt();
  renderResultsTable();
  renderTimelineDiagram();
}

function algorithmLabel(key) {
  return {
    fcfs: "FCFS",
    sjf: "SJF",
    srtf: "SRTF",
    priority: "Priority",
    rr: "Round Robin",
  }[key];
}

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) return "0";
  return Number(value.toFixed(digits)).toString();
}

function renderMetrics() {
  const { metrics } = latestResult;
  const items = [
    ["Avg waiting", formatNumber(metrics.averageWaiting), "time units"],
    ["Avg turnaround", formatNumber(metrics.averageTurnaround), "time units"],
    ["Avg response", formatNumber(metrics.averageResponse), "time units"],
    ["CPU usage", `${formatNumber(metrics.cpuUtilization)}%`, `${metrics.busyTime} busy units`],
    ["Throughput", formatNumber(metrics.throughput), `${metrics.contextSwitches} switches`],
  ];

  ui.metricsGrid.innerHTML = items
    .map(
      ([label, value, sub]) => `
        <article class="metric-card">
          <div class="metric-label">${label}</div>
          <div class="metric-value">${value}</div>
          <div class="metric-sub">${sub}</div>
        </article>
      `,
    )
    .join("");
}

function segmentColor(segment) {
  if (segment.pid === "IDLE") return "var(--idle)";
  const process = latestResult.metrics.processMap.get(segment.pid);
  return process ? process.color : PROCESS_COLORS[0];
}

function segmentLabel(segment) {
  if (segment.pid === "IDLE") return "Idle";
  const process = latestResult.metrics.processMap.get(segment.pid);
  return process ? process.name : segment.pid;
}

function chartWidth() {
  const totalTime = Math.max(1, latestResult.metrics.totalTime);
  return Math.max(760, totalTime * 62);
}

function renderGantt() {
  const { timeline, metrics } = latestResult;
  const total = Math.max(1, metrics.totalTime);
  const width = chartWidth();
  ui.ganttTrack.style.width = `${width}px`;
  ui.ganttAxis.style.width = `${width}px`;

  if (!timeline.length) {
    ui.ganttTrack.innerHTML = `<div class="empty-state">No schedule</div>`;
    ui.ganttAxis.innerHTML = "";
    return;
  }

  ui.ganttTrack.innerHTML = timeline
    .map((segment) => {
      const widthPercent = ((segment.end - segment.start) / total) * 100;
      return `
        <div class="gantt-segment ${segment.pid === "IDLE" ? "is-idle" : ""}"
          style="width:${widthPercent}%; background:${segmentColor(segment)}"
          title="${escapeHtml(segmentLabel(segment))}: ${segment.start} to ${segment.end}">
          <span class="segment-label">
            <span>${escapeHtml(segmentLabel(segment))}</span>
            <span class="segment-duration">${segment.start}-${segment.end}</span>
          </span>
        </div>
      `;
    })
    .join("");

  const marks = [...new Set([0, ...timeline.flatMap((segment) => [segment.start, segment.end])])].sort(
    (a, b) => a - b,
  );
  ui.ganttAxis.innerHTML = marks
    .map(
      (mark) => `
        <span class="axis-mark" style="left:${(mark / total) * 100}%">${mark}</span>
      `,
    )
    .join("");
}

function renderResultsTable() {
  ui.resultsTableBody.innerHTML = latestResult.metrics.rows
    .map(
      (row) => `
        <tr>
          <td>
            <span class="pid-cell">
              <span class="swatch" style="background:${row.color}"></span>
              ${escapeHtml(row.name)}
            </span>
          </td>
          <td>${row.arrival}</td>
          <td>${row.burst}</td>
          <td>${row.completion}</td>
          <td>${row.turnaround}</td>
          <td>${row.waiting}</td>
          <td>${row.response}</td>
        </tr>
      `,
    )
    .join("");
}

function tickStep(total) {
  if (total <= 16) return 1;
  if (total <= 40) return 2;
  return Math.ceil(total / 16);
}

function renderTimelineDiagram() {
  const { processes: cleanProcesses, timeline, metrics } = latestResult;
  const total = Math.max(1, metrics.totalTime);
  const step = tickStep(total);
  const marks = [];

  for (let t = 0; t <= total; t += step) marks.push(t);
  if (marks[marks.length - 1] !== total) marks.push(total);

  const rows = cleanProcesses
    .map((process) => {
      const blocks = timeline
        .filter((segment) => segment.pid === process.id)
        .map(
          (segment) => `
            <span class="run-block"
              style="left:${(segment.start / total) * 100}%; width:${((segment.end - segment.start) / total) * 100}%; background:${process.color}"
              title="${escapeHtml(process.name)}: ${segment.start} to ${segment.end}">
              ${segment.start}-${segment.end}
            </span>
          `,
        )
        .join("");

      return `
        <div class="timeline-row">
          <div class="timeline-label">${escapeHtml(process.name)}</div>
          <div class="timeline-track">
            ${blocks}
          </div>
        </div>
      `;
    })
    .join("");

  ui.timelineDiagram.innerHTML = `
    <div class="timeline-board" style="width:${chartWidth()}px">
      <div class="timeline-row ruler">
        <div class="timeline-label">Time</div>
        <div class="timeline-track">
          ${marks
            .map(
              (mark) => `
                <span class="time-tick" style="left:${(mark / total) * 100}%">
                  <span>${mark}</span>
                </span>
              `,
            )
            .join("")}
        </div>
      </div>
      ${rows}
    </div>
  `;
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

if (typeof module !== "undefined") {
  module.exports = {
    scheduleProcesses,
    sanitizeProcesses,
  };
}
