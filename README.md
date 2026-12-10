# Day Flow

**Build a better day with clear study goals, helpful routines, and honest progress.**

Day Flow brings study, breaks, sleep, habits, planning, and progress tracking into one offline-first workspace. Use it in a browser, install it as a Progressive Web App (PWA), or run it as a Windows desktop app.

---

## Install Day Flow for Windows

### Option 1 — Install a ready-made Windows app

For users who only want to use the app:

1. Open the [Day Flow GitHub Releases](https://github.com/xpro-shell/Personal-Time-Tracker/releases) page.
2. Download the latest **Day Flow-Setup-<version>.exe** installer.
3. Double-click the installer and follow the setup steps.
4. Choose a Start Menu shortcut and/or Desktop shortcut.
5. Launch **Day Flow** from the Start Menu or Desktop.

You do not need Git, Node.js, or a terminal for this option. The installer is currently unsigned, so Windows SmartScreen may show a warning.

### Option 2 — Build and install the Windows app from source

For developers or users who want to build the installer themselves:

1. Install **Git** and **Node.js 20.19 or newer**.
2. Open Command Prompt and run:

```cmd
git clone https://github.com/xpro-shell/Personal-Time-Tracker.git
cd Personal-Time-Tracker
npm install
npm run electron:build:win
```

3. When the build finishes, open the `release` folder.
4. Run the **Day Flow-Setup-<version>.exe** file and follow the installer.

The setup file installs Day Flow like a regular Windows app. You can later open it from the Start Menu or Desktop shortcut.

---

## Install Day Flow as a browser app (PWA)

A PWA installs from the hosted Day Flow website and opens in its own app window.

1. Open the Day Flow website in **Google Chrome** or **Microsoft Edge**.
2. In Chrome, select the install icon in the address bar, or open **⋮ → Cast, save, and share → Install page as app**.
3. In Edge, open **… → Apps → Install this site as an app**.
4. Confirm the install. Open Day Flow later from your browser’s Apps list, Start Menu, or Desktop shortcut.

PWA installation requires the site to be served securely over HTTPS (or from localhost during development). To run the web app locally from source instead, use:

```cmd
git clone https://github.com/xpro-shell/Personal-Time-Tracker.git
cd Personal-Time-Tracker
npm install
npm run dev
```

Then open **http://localhost:3000**. Press **Ctrl+C** in the terminal to stop the development server.

---

## What Day Flow does

Day Flow helps you organize your time and build consistent routines:

- **Study tracking:** run focus sessions, see progress toward your daily study goal, and manage unfinished study time with carry-forward and catch-up tools.
- **Study game modes:** choose structured approaches such as Bank, Active Recall, Spaced Repetition, Pomodoro, Kaizen, and Hansei reflection.
- **Breaks and sleep:** track breaks and sleep alongside study time, with a daily break bank and overnight sleep logging.
- **Habits:** create and track custom habits, including timed, check-off, quantity, and step-based habits.
- **Planning and tasks:** organize tasks and plan your day with a flexible timetable.
- **Reminders and timers:** use smart reminders, a corner clock, focus timers, and a detachable timer window in the Windows app.
- **Progress and motivation:** review activity charts, streaks, XP, levels, and personal achievements.
- **Flexible workspace:** choose themes, adjust your layout, and use the app offline.
- **Your records:** export and restore backups. Local browser data stays on that device unless you export it or use a connected sync feature.

### Build the web app

To create the production web files:

```cmd
npm install
npm run build
```

To serve the built web app locally:

```cmd
npm start
```

For development and verification, the repository also provides `npm test` and `npm run lint`.

