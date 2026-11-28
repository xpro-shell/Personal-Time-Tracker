# Personal Time Tracker & Desk Analytics

A minimalist, high-focus time tracking system designed for laptop-first desk workflows. It automates WhatsApp chat log imports, tracks study, music (riyaz), and content sessions, calculates carry-forward study deficits and earned break surpluses with celebratory animations, enforces an active 2-hour break countdown with zero-break red alerts, and features an end-of-day reconciliation modal that logs reasons or routes unapproved hours into the "Vault of Lost Time".

### User Review & Critical Decisions

> [!IMPORTANT]
> The plan has been revised to incorporate your explicit carry-forward mechanics, celebratory animations, and Day-Close Reconciliation system:

- **Confirmed Decision 1: Authentication & Persistence**: Firebase Authentication (Google popup sign-in) with Cloud Firestore for real-time multi-device cloud synchronization.
- **Confirmed Decision 2: Visual Aesthetic**: High-legibility monochrome dark mode (`#09090B` neutral canvas, `#18181B` structural cards, `#FAFAFA` text) with tabular numerals and zero-pill typography.
- **Confirmed Decision 3: Gamification & XP**: XP awarded for hitting daily 6h study quota (+100 XP), maintaining multi-day focus streaks (+25 XP/day), and daily riyaz logs (+50 XP).
- **Confirmed Decision 4: 2-Hour Break Countdown & Red Alert**:
  - Daily 2-hour (120 min) break quota decrements in real time whenever a break is active.
  - When the 2h break runs out (`00h 00m`), a red alert triggers: **"Break is over. Your 2-hour break quota is exhausted. Only focus hours left!"**
- **Confirmed Decision 5: Two-Way Carry-Forward & Celebratory Break Animation (New)**:
  - **Study Deficit Carry-Forward**: If the 6h focus target is not met (e.g. 2h left undone), that debt carries forward to the next day's focus requirement (e.g., $6\text{h} + 2\text{h} = 8\text{h}$).
  - **Earned Break Bank Reserve**: Any unused portion of the 2h break carries forward into an accumulated Break Bank. A motivating "Earned Break Bank" celebratory animation (smooth glowing counter rollup with XP sound/visual spark) plays when saving break hours.
- **Confirmed Decision 6: Day-End Reconciliation Ritual & The "Vault of Lost Time" (New)**:
  - At the end of the day (or via the "Close Day / Logout" action), a **Day Wrap & Carry-Forward Modal** opens.
  - The user must provide a brief reason for carrying forward unstudied hours or surplus breaks (e.g., *"Urgent client bug fix"*, *"Travel"*, *"Saved break for weekend riyaz marathon"*).
  - **Approved Carry-Forward**: Enters tomorrow's active ledger.
  - **Unreconciled / Skipped**: Diverted into the **"Vault of Lost Time"** (an immutable historical ledger of written-off debt) so it doesn't burden the next day, but remains visible during weekly reviews.

---

### 1. Overview & Core Concept

- **What It Does**: Personal Time Tracker manages daily productivity through rigorous time accounting. It parses chat logs and desk shortcodes, calculates live study deficits and earned break surpluses, holds the user accountable through mandatory end-of-day reason-logging, and visualizes longitudinal trends via an hourly heatmap (by weekday) and topic distribution charts.
- **Target Audience / Persona**: Built for Manav, a developer, student, and musician who demands honest desk tracking without loose ends.
- **Key Value**: Eliminates unaccounted productivity leaks. Break time is strictly rationed; unused break is celebrated and banked; unstudied hours require written justification or face public retirement into the Vault of Lost Time.

---

### 2. User Experience & Visual Design

#### Key User Flows
1. **Authentication & Session Boot**: User signs in via Firebase Google Authentication. The system loads active sessions, current streak, the day's study deficit/surplus, remaining break quota, and banked reserves.
2. **Desk Action Bar & 2-Hour Break Decrementer**:
   - Shortcodes (`S on [topic]`, `S off`, `bon`, `boff`, `riyaz`) or button taps trigger timers.
   - Live break countdown ticks down second-by-second from the 2-hour budget.
   - When break reaches 0 seconds: red alert banner flashes **"BREAK IS OVER — Quota Exhausted! Now only focus hours left."** with urgent visual cue.
3. **Earned Break Celebration**:
   - When closing a productive study block with unspent break time, the user sees an interactive celebratory motion widget ("+1h 15m Banked to Break Reserve!") with smooth numeric rollup.
4. **Day-End Wrap Ritual & Reconciliation**:
   - Clicking "Close Day" or on date transition triggers the **Day Reconciliation Sheet**.
   - Displays:
     - Today's completed Study vs 6h Quota ($\pm\Delta$)
     - Today's used Break vs 2h Quota ($\pm\Delta$)
   - For any carry-forward hours, requires typing a quick reason:
     - *If reason submitted*: hours roll over to tomorrow's bank.
     - *If user declines or skips*: hours are permanently sealed into the **Vault of Lost Time** with an "Unaccounted Deficit" seal.
5. **WhatsApp Chat Importer**:
   - Drops `.txt` or `.zip` files from WhatsApp.
   - Matches messy keywords (`OTD`, `bon`, `Luck off`, `out`) via editable Word List.
   - Non-time notes go to the Review List; missing "off" entries go to "To Fill". Deduplication prevents re-importing identical timestamps.
6. **Analytics & Vault View**:
   - 24-hour by weekday heatmap, topic breakdown, XP streak counter.
   - "Vault of Lost Time" tab displaying archived write-offs and reflection notes.

#### Visual Identity & Theme
- **Aesthetic Direction**: High-focus Swiss dark desk terminal. Clean hairline borders (`border-white/10`), unboxed inline metadata (`·`), zero candy pills or distracting gradients.
- **Color Palette**:
  - Background Canvas: `#09090B` (zinc-950)
  - Structural Cards: `#141416` (zinc-900/60) with `1px solid rgba(255, 255, 255, 0.08)`
  - Text: `#FAFAFA` (zinc-50) and `#A1A1AA` (zinc-400)
  - Break Normal: `#E4E4E7` (zinc-200)
  - Break Exhausted: Crimson `#DC2626` / `#EF4444` on `#450A0A`
  - Earned Break Reward: Subtle Emerald `#10B981` highlight during the celebratory roll-up
  - Vault of Lost Time: Deep muted slate `#71717A` with vintage typewriter aesthetic
- **Typography**: `Plus Jakarta Sans` or `Manrope` for headers and buttons, paired strictly with monospace tabular figures (`JetBrains Mono`, `tabular-nums`) for timers, balances, and heatmaps.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Two-Way Carry-Forward with Day-Close Justification Gate**
  - *Chosen Approach*: Unstudied hours and unused break time do not blindly vanish or blindly roll over. At day close, the user must write a reason to carry forward; otherwise, unstudied hours are moved into the "Vault of Lost Time".
  - *Why*: Encourages genuine reflection and prevents perpetual runaway debt while still giving users the option to carry forward when genuine reasons exist.
- **Decision 2: Celebratory Animation for Earned Break Reserve**
  - *Chosen Approach*: When a day ends with unused break, a joyful motion animation (particles and numeric counter rollup) rewards the discipline of staying under the 2-hour break limit.
  - *Why*: Provides positive reinforcement for focus discipline.
- **Decision 3: Real-Time Decrementing Break Clock with Red Alert**
  - *Chosen Approach*: Break timer counts down live from 2 hours. At 00:00:00, the widget shifts to crimson with an audio-visual warning.
  - *Why*: Directly enforces the requested 2-hour hard ceiling.
- **Decision 4: Cloud Sync via Firebase with Offline Resilience**
  - *Chosen Approach*: Firestore synchronizes all records under `users/{userId}/...` while caching locally so desk work continues without interruption during offline moments.

---

### 4. Technical Architecture & Data Strategy

```
┌────────────────────────────────────────────────────────────────────────┐
│                          React Client (Vite)                           │
│                                                                        │
│  ┌──────────────────────┐  ┌────────────────────────────────────────┐  │
│  │     Top Bar Contract │  │  Game & Quota Card (XP, Streaks)       │  │
│  └──────────┬───────────┘  └───────────────────┬────────────────────┘  │
│             │                                  │                       │
│  ┌──────────▼───────────┐  ┌───────────────────▼────────────────────┐  │
│  │  Quick Logger Box    │  │  Break Bank Engine (2h Decrementer)    │  │
│  │  (Shortcodes / Taps) │  │  [Live Countdown] -> [RED ALERT 0h]    │  │
│  └──────────┬───────────┘  └───────────────────┬────────────────────┘  │
│             │                                  │                       │
│  ┌──────────▼───────────┐  ┌───────────────────▼────────────────────┐  │
│  │  Day-Close Wrap Up   │  │  Daily Timeline & Hourly Heatmap       │  │
│  │  (Reason or Vault)   │  │  (Mon-Sun x 24h Grid, Topic Stats)     │  │
│  └──────────┬───────────┘  └───────────────────┬────────────────────┘  │
│             │                                  │                       │
│  ┌──────────▼───────────┐  ┌───────────────────▼────────────────────┐  │
│  │  WhatsApp Importer   │  │  Vault of Lost Time & Review List      │  │
│  │  (Parser & Preview)  │  │  (Unreconciled Deficits / Non-times)   │  │
│  └──────────┬───────────┘  └───────────────────┬────────────────────┘  │
└─────────────┼──────────────────────────────────┼───────────────────────┘
              │                                  │
              ▼                                  ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   Firebase Authentication & Firestore                  │
│                                                                        │
│  • users/{userId}                                                      │
│      ├── timeEntries/{entryId}    [timestamp, type, topic, duration]   │
│      ├── dailySummaries/{dateId}  [studyDone, breakUsed, reason, status│
│      ├── vaultEntries/{vaultId}   [date, hoursLost, note, type]        │
│      ├── wordMappings/{mapId}     [triggerWord, mappedAction]          │
│      └── reviewItems/{itemId}     [rawMessage, timestamp, status]      │
└────────────────────────────────────────────────────────────────────────┘
```

#### Phased Implementation Order
1. **Phase 1: Firebase Auth & Security Foundations**
   - Provision Firebase via `show_aistudio_ui` and `fax` RPC.
   - Establish `firebase-blueprint.json` and deploy hardened `firestore.rules`.
   - Setup React Auth provider with Google login and user profile persistence.
2. **Phase 2: Break Bank Decrementer, Red Alert & Carry-Forward Engine**
   - 2-hour daily break pool counter with active countdown and red alert trigger.
   - 6-hour daily study target with carry-forward debt calculation.
   - Celebratory "Earned Break Bank Reserve" animation on banking unused breaks.
3. **Phase 3: Day-Close Reconciliation Ritual & "Vault of Lost Time"**
   - End-of-day summary dialog prompting for carry-forward justification.
   - Logic to either commit rollover balance or route unapproved hours to the Vault of Lost Time.
   - Vault viewer displaying historical write-offs and reflections.
4. **Phase 4: Desk Quick Logger & WhatsApp Parser**
   - Shortcode input (`S on [topic]`, `S off`, `bon`, `boff`, `riyaz`) and desk buttons.
   - WhatsApp parser (.txt/.zip) with fuzzy word list matching, duplicate prevention, and "To Fill" gap detection.
5. **Phase 5: Analytics, Heatmap & Insights**
   - 24-hour by weekday focus heatmap (hour by weekday grid).
   - Topic breakdown bar chart.
   - XP streaks, personal focus peak hours, and scientific study principles.
6. **Phase 6: PWA Offline Support, Multi-Visualization Analytics & Reset Protocol (Completed)**
   - PWA configuration with `vite-plugin-pwa`, Web App Manifest (`/manifest.webmanifest`), workbox caching rules, and all required icons (192x192, 512x512, maskable, apple-touch-icon).
   - Windows desktop app install trigger with guided modal for Chrome & Edge.
   - Offline detection banner and local cache continuity.
   - Multi-visualization toggle in Timeline & Analytics: Heatmap, 24h Donut/Pie distribution, Session Candlestick intervals, and Hourly Stacked bars.
   - Restorative sleep tracking (indigo quota meter and custom time logger).
   - Clear Reset Protocol: Live countdown to Midnight (00:00 local time) and manual Day Logout / OTD reconciliation via `ResetInfoModal`.
7. **Phase 7: Editable Custom Habits Hub, Studio Aesthetic Redesign & Motivation Engine (Completed)**
   - Custom editable habits system (`CustomHabitsManager`, `HabitCard`) enabling users to rename Riyaz or add custom routines (Gym, Reading, Meditation, Deep Work) with custom quotas, auto-extensions, and color themes.
   - Updated Firestore blueprint and rules with `CustomHabit` schema and `/users/{userId}/customHabits` rules, deployed successfully.
   - Step-by-step section-wise scrolling layout (01. Command -> 02. Focus -> 03. Break -> 04. Sleep -> 05. Habits Hub -> 06. Visuals -> 07. Insights) with mobile-first sticky step navigator.
   - Elegant Raj Shamani studio visual palette with deep matte charcoal (`#0c0c0f`), warm gold/bronze accents, and bespoke section background shades.
   - Minimalist cinematic IntroAnimation component with smooth auto-dismiss and top-bar replay.
   - Day Login / Logout affirmative audio beeps (`playDeskLoginBeep()`, `playDeskLogoutBeep()`), bold live date and time display, and motivational quote animation (`MotivationModal`).
