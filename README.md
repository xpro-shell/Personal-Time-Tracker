# Day Flow

A minimalistic, local-first productivity dashboard for tracking study sessions, breaks, sleep, habits, achievements, and daily progress. It includes a timeline, analytics, and a review queue for keeping activity records up to date.

## Run it locally

You need **Git**, **Node.js 20.19 or newer**, and npm. From a terminal, run:

```sh
git clone https://github.com/xpro-shell/Personal-Time-Tracker.git
cd Personal-Time-Tracker
npm install
npm run dev
```

Then open **http://localhost:3000** in your browser. To stop the development server, press **Ctrl+C** in the terminal.

The repository allows the `esbuild` install script because Vite needs it to install its platform binary. Other dependency install scripts are not automatically approved. If npm reports blocked scripts, review the package names and approve only the scripts you trust.

## Features

- Track study against a 6-hour daily target and breaks against a 2-hour quota.
- Log sleep and custom habits, including music practice.
- Review daily activity in a timeline and visual analytics.
- Track achievements, reconcile missed time, and manage carry-forward or archived study debt.
- Use the review queue to resolve untracked or uncertain time.
- Use the app offline; activity and settings are stored in the browser on that device.
- Install as a Progressive Web App in supported browsers.

## Recent updates

### November 16, 2026

- Added more visual design and color choices, including background options such as Studio Light, to suit different preferences.
- Added a quick way to start logging activities beyond study, such as watching television, using a shortcut available by swiping from the left on mobile or hovering at the left edge on desktop.
- Removed outdated files and the WhatsApp importer, and refreshed the review queue so it starts blank and is ready for items that need attention.
- Added hourly prompts to record what you did. Untracked hours can be sent to the review queue, where users can choose how to handle them.
- Fixed the introduction flow so the app waits for the user to tap before continuing when prompted to “Tap anywhere to continue.”

### v2.0 "Level Up" (18 Nov 2026)

**✨ New**
- **Pause button:** every timer now has a Pause button.
- **RankPulse AI(Beta):** a small gaming circle button in Progress and Graphs below. Ask it things like "How much did I grow this week?" or "What's my all-time progress?". It's still in testing, so answers may not be perfect yet.
- **Active Desk Time tracking:** your desk time is now tracked and shows in Progress and Graphs.
- **What's New popup:** after you update, you'll see what changed the first time you open the app.

**🎨 Better Look**
- Studio Light colours now change smoothly.
- More stylish and royal fonts in the Studio Light bundle.
- Cleaner headings: "Desk Center", day names, dates and other text now have the right size and importance.

**📊 New Progress and Graphs**
- The old timeline and heatmap are removed because they were too complicated.
- The new Progress section is simple and easy to read.
- Every activity on the Home page has a small button to see its progress by week, month or year.
- New templates in the Progress section, like Studio Light, so you can pick the look you like.
- Hourly progress is easier to see.

**🛠 Fixes and Improvements**
- **Vault** now shows This Week's lost time by default. You can switch to Total or Past time.
- **Sleep logging fixed:** you can now log sleep at any time, like 1 AM to 10 AM. Before, it only worked if you slept before 12 AM and woke up after.

### v2.5.0 "Midnight Continuity & Time Recovery" (19 Nov 2026)

**🌙 Midnight Fixes**
- **Sessions that cross midnight:** Study, Break or Sleep sessions running past 12:00 AM now stay on the day they started, including any notes you add after midnight, until you stop the session.
- **Desk Timer keeps going:** if your Desk Timer is still running past midnight, yesterday stays open so you can finish your remaining time. Click **Reset to Today** in Desk Command Center when you're ready to move on.
- **Send time back to yesterday:** use **Send Time Back** in the Past Weekday banner, or **Prev Day** on any entry in Activity Progress, to move after-midnight logs to yesterday. Any shortfall or Vault debt clears automatically.

**🔕 Less Distraction**
- The hourly "untracked time" popups are gone. Your manual timers, notes and shortcuts all work as before.

**🔒 Your Data Is Safe**
- Updating with `git pull` never touches your logs, carried-forward balances, Vault hours, custom habits or XP.

### v2.6.2 "Streaks, Weekend Catch-Up & Honest Growth" (27 Nov 2026)

**🔥 Streak**
- Your streak now counts real days. Every day you study at least 30 minutes adds to it, and weekends with no study don't break it.
- It is calculated from your saved history, so your number may change after you update.

**📅 Study Debt**
- Studying on Saturday or Sunday now pays back study debt carried from the week. Weekends never add new debt.

**📊 Honest Growth**
- If an activity had 0 minutes in the previous period, Progress now shows "New" instead of a made-up percentage.

**🛠 Fixes**
- Study Quota and Break Bank now use your local date after midnight. Before, they could show yesterday's date.

**🔒 Your Data Is Safe**
- Updating never changes your logs, Vault hours, carried-forward balances, habits or XP.

## Optional configuration

Most local tracking features do not require a `.env` file. Some AI Studio or Gemini-powered functionality may need a Gemini API key and deployment-specific configuration. See [`.env.example`](.env.example) for available settings.
### v2.6.3 "Weekend Catch-Up & Day Off" (27 Nov 2026)

**🏖 Day Off**
- There is a new "Day Off" button on the Study card. Mark a weekday as a day off and no new study debt is added that day. It also won't break your streak.

**🎯 Weekend Catch-Up**
- If you carry study debt into a Saturday, Sunday or day off, the Study card turns into a Catch-Up card. It shows how much debt is left and counts down live as you study, with a progress bar, milestones and a celebration when the debt is cleared.
- Study time you add later to a weekend or day off, using Send Time Back or a past log, now also pays down the debt.
- Your carried debt itself updates when the day ends.

**🌑 AMOLED — Pure Void Template**
- Added a full true-black (`#000000`) **AMOLED — Pure Void** template inside Studio Design & Templates with bright white typography and zero-glow cards built for OLED displays and battery saving.

**🔒 Your Data Is Safe**
- Updating never changes your logs, Vault hours, carried-forward balances, habits or XP.

### v2.7.0 "Settings & Your Layout" (27 Nov 2026)

**⚙️ New Settings**
- A new gear button in the top bar opens Settings, with tabs for Layout, Look and Data.

**🧩 Your Layout, Your Rules**
- Switch sections on or off: Desk Timer, Break Bank, Sleep, Habits, Life shortcuts, Achievements and the RankPulse chatbot. The layout adjusts automatically.
- Three presets: Everything, Balanced and Pure Focus.
- Hidden sections keep their saved data. Desk Timer and Break Bank also stop adding new time while they are off.

**🔒 Your Data Is Safe**
- Updating never changes your logs, Vault hours, carried-forward balances, habits or XP.

### v2.8.0 "Timetable Studio & Smart Reminders" (28 Nov 2026)

**🗓 Timetable**
- There is a new Timetable section on the Desk page and a Timetable tab. Choose from four layouts: Timeline, Day Blocks, Weekly Grid and Focus Queue.
- Drag blocks from the Activity Bank onto the grid. Move or resize them and undo or redo any change. It works with mouse and touch.
- Start a real timer from any block. Each block shows planned and done time.
- Your timetable starts empty. Use a starter template or build your own.

**🔔 Smart Reminders (off by default)**
- Get study check-ins, a "break is over" reminder with a one-tap Resume button, an optional desk-idle nudge, and alerts before your timetable blocks.
- Turn them on in Settings → Reminders. You can choose sounds, upload your own, and enable desktop notifications. Reminders only work while the app is open.

**🔒 Your Data Is Safe**
- Updating never changes your logs, Vault hours, carried-forward balances, habits or XP. Your timetable and reminder settings are now included in backups.

### v2.10.0 "Tasks, Your Order & Cleaner Vault" (29 Nov 2026)

**✅ Premium Tasks**
- A new Today Focus card with a progress ring, an "Up next" task and quick add. Type "tomorrow" at the end of a task to set its date.
- A new Tasks tab with a Task Board: Today, Tomorrow, Later and Done. Drag a card between columns to change its date, and star your top tasks.

**🧩 Choose Your Order**
- In Settings → Layout → Section order, set which sections come first using drag or arrows. Presets: Tracker first, Planner first and Tasks first.

**🗃 Cleaner Vault**
- This Week keeps the full list. Older weeks are summarized as one total. The first time, the app asks before tidying and offers a backup. You can turn it off in Settings → Data.

**🗓 Simpler Timetable**
- The Timetable is now just for planning and reminders. The Start button was removed.

**🎮 Games (coming soon)**
- A locked Game Modes button shows what's coming in the next update.

**🧹 Less Interruption**
- The robot tutorial no longer opens by itself. You can replay it from Settings.

**🔒 Your Data Is Safe**
- Updating never changes your logs, carried-forward balances, habits or XP. Vault entries are only summarized after you confirm.
## Windows Desktop App (Electron)

You can run Day Flow as a Windows desktop app alongside the web app. Both share the same core UI, offline-first storage, corner clock timer, and smart reminders.

### Run Desktop App in Development

```sh
npm install
npm run electron:dev
```

This starts the local Express/Vite dev server on port 3000 and opens the context-isolated Electron desktop window.

### Build the Windows NSIS Installer

```sh
npm run electron:build:win
```

This compiles the web bundle (`dist/`), compiles the Electron main and preload scripts (`dist-electron/`), generates `desktop-assets/icon.ico`, and writes the Windows setup wizard `.exe` into `release/` (for example, `release/Day Flow-Setup-2.15.0.exe`). Building the NSIS `.exe` works natively on Windows (cross-compiling the NSIS installer from Linux requires `wine` to run `makensis.exe`).

> Note: The installer is **not code-signed** by default unless you configure a Windows code-signing certificate in your local `electron-builder` environment. Windows Defender SmartScreen may prompt for confirmation when running an unsigned installer ("More info" -> "Run anyway").

### Installing & Using on Windows

1. Run the generated `.exe` installer from `release/`. Choose your install folder and optional Desktop / Start Menu shortcuts.
2. **Permissions & Notifications**: Native Windows alerts use Windows Toast Notifications. Windows controls notification banner style, sound, and Focus Assist / Do Not Disturb behavior via **Windows Settings -> System -> Notifications**.
3. **Close vs. Tray Mode**: Closing the main window exits the app completely by default so no scheduled alerts fire after quit. You can opt into **Keep running in system tray on close** inside **Settings -> Reminders**.
4. **Data Location**: Desktop preferences and detached timer restart snapshots are saved per Windows user in `%APPDATA%\Day Flow` (preserving upgraded `%APPDATA%\Personal Time Tracker` data automatically) alongside your existing local tracker storage.

## Developer commands

```sh
npm run dev               # Start web dev server (http://localhost:3000)
npm run build             # Build web production bundle
npm run preview           # Preview the web production build locally
npm run lint              # Type-check web + Electron TypeScript
npm test                  # Run automated unit tests
npm run electron:compile  # Compile Electron main & preload scripts
npm run electron:dev      # Run Electron against local dev server
npm run electron:build:win # Build Windows NSIS installer (.exe) into release/
```

This repository currently does not list a software license. Ask the owner before redistributing it.
