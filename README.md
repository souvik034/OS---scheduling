# OS Scheduling Simulator

A browser-based CPU scheduling simulator for Operating Systems practice. It lets you enter process details, choose a scheduling algorithm, and visualize the result with metrics, a Gantt chart, and a process timeline diagram.

## Features

- Supports FCFS, SJF, SRTF, Priority Scheduling, and Round Robin.
- Editable process table with arrival time, burst time, and priority.
- Adjustable process count and Round Robin time quantum.
- Sample process data for quick testing.
- Gantt chart for the computed CPU timeline.
- Per-process diagram showing when each process runs.
- Results table with completion, turnaround, waiting, and response times.
- Summary metrics for average waiting time, average turnaround time, average response time, CPU usage, throughput, and context switches.
- Light and dark theme toggle.

## Run Locally

This is a static web project, so no build step is required.

Open this file in a browser:

```text
index.html
```

Or, from this project folder, start a simple local server:

```powershell
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## How To Use

1. Select a scheduling algorithm.
2. Enter the number of processes or add processes manually.
3. Update each process arrival time, burst time, and priority.
4. For Round Robin, set the time quantum.
5. Click `Run` to recompute the schedule.
6. Review the metrics, Gantt chart, process diagram, and results table.

## Scheduling Algorithms

- `FCFS`: First Come, First Served.
- `SJF`: Shortest Job First, non-preemptive.
- `SRTF`: Shortest Remaining Time First, preemptive.
- `Priority`: Non-preemptive priority scheduling. Lower priority number runs first.
- `Round Robin`: Preemptive scheduling using the selected time quantum.

## Project Structure

```text
OS-Scheduling-Simulator/
  index.html
  app.js
  styles.css
  README.md
```

## Notes

- Process values are sanitized before scheduling.
- Burst time and priority are kept at a minimum of `1`.
- Arrival time is kept at a minimum of `0`.
- The app runs entirely in the browser and does not need a backend.
