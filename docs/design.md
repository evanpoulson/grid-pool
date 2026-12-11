# GridPool UI design spec

This is the handoff for building the GridPool frontend. It covers the look, the tokens, the components, every screen, and how each screen behaves on phones.

- **Mockups (clickable, light and dark):** https://claude.ai/artifact/YP8qZ64WgZ6brbg2H7zkYQ. Pages: Public, Owner, Operator, Explorations.
- **Figma (tokens, components, desktop and mobile frames):** https://www.figma.com/design/KramYVulKIBqK0OEpbEPTA
- **Where this file goes:** `docs/design.md`. This file wins when the mockups, Figma and this text disagree.

The stack is React 19, Vite, TS and Tailwind 4. There is no chart library and none is added. Charts are plain SVG.

---

## 0. Rules for whoever builds this

1. **Follow the data model and don't invent fields.** Sites have no names, so show the street and city. There are no live power flows; show what DISPATCHED says (command and target) plus the latest READING. There are no payout dates or account numbers.
2. **Apple-like and quiet.** That means flat surfaces, hairline borders and one accent colour. Don't use gradients, glows, glassmorphism, emoji, drop-shadow stacks or decorative blobs. Shadows are allowed only on overlays (menus, sheets, dialogs).
3. **Desktop first, phone must work.** The demo runs on a PC at 1440 wide. Every screen also has to work at 360 to 430 wide (section 4).
4. **Light and dark.** Theme comes from a toggle and is saved in `localStorage` (`gp-theme` = `light` | `dark`). The first visit follows `prefers-color-scheme`.
5. **Keep the existing routes and nav labels** from `App.tsx` and `Layout.tsx`. The only new owner route is `/owner/dispatches` (section 5.7).
6. **Accessibility is AA.** Text contrast is at least 4.5:1. Every interactive target is at least 44×44. Focus rings are visible. Status is never shown by colour alone, so a pill always has a word.

> **TL;DR:** Use real data only, keep it flat and calm with one green, build desktop first but make phones work, support light and dark, keep the current routes, and make it accessible.

---

## 1. Design tokens

### 1.1 Colour

| Token | Light | Dark | Used for |
|---|---|---|---|
| `bg` | `#F5F5F7` | `#000000` | Page background |
| `sidebar` | `#FBFBFD` | `#0D0D0E` | Sidebar, mobile top bar, tab bar |
| `surface` | `#FFFFFF` | `#1C1C1E` | Cards, tables, sheets |
| `field` | `#F2F2F7` | `#2C2C2E` | Segmented control track, quiet fills |
| `field-bg` | `#FFFFFF` | `#2C2C2E` | Text input background |
| `field-border` | `#D2D2D7` | `#48484A` | Input and secondary button border |
| `border` | `#E5E5EA` | `#2C2C2E` | Card borders, table row lines, dividers |
| `text` | `#1D1D1F` | `#F5F5F7` | Body text |
| `muted` | `#6E6E73` | `#A1A1A6` | Secondary text, labels, captions |
| `accent` | `#1B7F4C` | `#32D16F` | Primary buttons, logo, active device lines |
| `on-accent` | `#FFFFFF` | `#002611` | Text on accent |
| `accent-soft` | `#DDF3E6` | `#123D25` | Current nav item, hero scene background |
| `link` | `#1B7F4C` | `#4ADE80` | Links, quiet buttons, current nav text |
| `bar-dim` | `#A9DABF` | `#2F5E43` | Non-highlighted chart bars |
| `ok-bg / ok-text / ok-dot` | `#DDF3E6 / #14663D / #1B7F4C` | `#123D25 / #4ADE80 / #32D16F` | Online, Approved, Paid |
| `warn-bg / warn-text / warn-dot` | `#FDF0DC / #8A4100 / #C25E00` | `#43290A / #FFB340 / #FF9F0A` | Pending (verification or payment) |
| `err-bg / err-text / err-dot` | `#FDECEA / #B3261E / #B3261E` | `#3A1614 / #FF9A93 / #FF6961` | Rejected, Failed, errors |
| `info-bg / info-text / info-dot` | `#DCEBFB / #0058B0 / #0066CC` | `#0F2B4A / #6CB6FF / #2997FF` | Dispatched, Active interval, notices |
| `neutral-bg / neutral-text` | `#EDEDF0 / #6E6E73` | `#2C2C2E / #A1A1A6` | Offline, Retired, Upcoming |

The house scene has its own colours, used only inside that drawing (section 6):

| Scene token | Light | Dark |
|---|---|---|
| `wall` | `#FFFFFF` | `#2C2C2E` |
| `roof` | `#E5E5EA` | `#3A3A3C` |
| `window` | `#E3EEF9` | `#5C4A1E` |
| `tree` | `#DDF3E6` | `#163A24` |
| `panel` | `#DCEBFB` | `#1E3A5F` |
| `sun` / `sun-fill` | `#C25E00` / `#FDF0DC` | `#FF9F0A` / `#43290A` |
| `device-off` | `#8E8E93` | `#8E8E93` |

> **TL;DR:** It's a grey-white (or black) base with one green. Status colours come in bg/text/dot triples. Dark mode is real black with slightly lighter cards.

### 1.2 Type

The font stack is `-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif`. Load Inter 400/500/600/700 from Google Fonts so Windows (the demo PC) gets Inter rather than Segoe.

| Style | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| Display | 48 / 52 | 700 | -0.02em | Landing headline, login pitch |
| Title | 34 / 40 (phone 28 / 34) | 700 | -0.02em | Page `h1` |
| Heading | 19 / 24 | 600 | -0.01em | Card titles |
| Stat | 28 / 32 (phone 24 / 28) | 600 | -0.01em | Numbers in stat tiles |
| Body | 15 / 22 | 400 | 0 | Default |
| Body strong | 15 / 22 | 500 | 0 | Table primary cell, nav |
| Label | 14 / 20 | 500 | 0 | Field labels, segmented options |
| Small | 13 / 18 | 400 | 0 | Captions, table headers, hints, pills |
| Button | 15 / 20 | 600 | 0 | Buttons |
| Input | 16 / 22 | 400 | 0 | Inputs, always 16 so iOS doesn't zoom |

Use `font-variant-numeric: tabular-nums` on every money, kW, kWh and % value, so numbers line up in tables.

### 1.3 Space, radius, size

- **Spacing scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48.
- **Radius:** pill 999, button and nav item 10 to 12, input 10, card 18, hero card 24, scene inner 14, logo 8.
- **Control height:** 44 minimum for buttons, inputs, nav items, tab items and table row actions.
- **Borders:** 1px `border` on cards, with no shadow. Overlays use `0 12px 32px rgb(0 0 0 / 0.12)` in light and a 1px `border` in dark.
- **Motion:** 150 ms ease-out for hover and press, and 200 ms for sheets and the drawer. Respect `prefers-reduced-motion` and stop the flow-line animation there.

### 1.4 Tailwind 4 setup (`src/index.css`)

```css
@import "tailwindcss";

/* Dark mode follows a .dark class on <html>, set by the theme toggle */
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;

  --color-bg: #F5F5F7;
  --color-sidebar: #FBFBFD;
  --color-surface: #FFFFFF;
  --color-field: #F2F2F7;
  --color-field-bg: #FFFFFF;
  --color-field-border: #D2D2D7;
  --color-border: #E5E5EA;
  --color-text: #1D1D1F;
  --color-muted: #6E6E73;
  --color-accent: #1B7F4C;
  --color-on-accent: #FFFFFF;
  --color-accent-soft: #DDF3E6;
  --color-link: #1B7F4C;
  --color-bar-dim: #A9DABF;
  --color-ok-bg: #DDF3E6;   --color-ok-text: #14663D;   --color-ok-dot: #1B7F4C;
  --color-warn-bg: #FDF0DC; --color-warn-text: #8A4100; --color-warn-dot: #C25E00;
  --color-err-bg: #FDECEA;  --color-err-text: #B3261E;  --color-err-dot: #B3261E;
  --color-info-bg: #DCEBFB; --color-info-text: #0058B0; --color-info-dot: #0066CC;
  --color-neutral-bg: #EDEDF0; --color-neutral-text: #6E6E73;

  --radius-card: 18px;
  --radius-hero: 24px;
}

/* Tailwind utilities read these variables, so overriding them flips the whole app */
.dark {
  --color-bg: #000000;
  --color-sidebar: #0D0D0E;
  --color-surface: #1C1C1E;
  --color-field: #2C2C2E;
  --color-field-bg: #2C2C2E;
  --color-field-border: #48484A;
  --color-border: #2C2C2E;
  --color-text: #F5F5F7;
  --color-muted: #A1A1A6;
  --color-accent: #32D16F;
  --color-on-accent: #002611;
  --color-accent-soft: #123D25;
  --color-link: #4ADE80;
  --color-bar-dim: #2F5E43;
  --color-ok-bg: #123D25;   --color-ok-text: #4ADE80;   --color-ok-dot: #32D16F;
  --color-warn-bg: #43290A; --color-warn-text: #FFB340; --color-warn-dot: #FF9F0A;
  --color-err-bg: #3A1614;  --color-err-text: #FF9A93;  --color-err-dot: #FF6961;
  --color-info-bg: #0F2B4A; --color-info-text: #6CB6FF; --color-info-dot: #2997FF;
  --color-neutral-bg: #2C2C2E; --color-neutral-text: #A1A1A6;
  color-scheme: dark;
}

body { @apply bg-bg text-text font-sans antialiased; }
```

To stop a flash of the wrong theme, add this inline script in `index.html` before the app loads:

```html
<script>
  const t = localStorage.getItem('gp-theme');
  if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches))
    document.documentElement.classList.add('dark');
</script>
```

> **TL;DR:** Paste this CSS. Classes like `bg-surface` and `text-muted` then just work, and adding `.dark` to `<html>` switches every colour at once.

---

## 2. Components

Put shared components in `src/components/ui/`. Each one uses only the tokens above.

| Component | Spec | States |
|---|---|---|
| **Logo** | 28×28, radius 8, `accent` fill, white bolt (`on-accent`). The wordmark "GridPool" sits beside it in Heading 19/600. | — |
| **Button** | 44px tall, 18px horizontal padding, radius 12, Button type, optional 18px icon with an 8px gap. | Variants: `primary` (accent fill, on-accent text), `secondary` (surface, 1px field-border), `danger` (err-bg fill, err-text), `quiet` (no fill, link text). Hover darkens 6% (use `color-mix`). Pressed is scale 0.98. Disabled is 40% opacity with `cursor-not-allowed`. Loading shows a 16px spinner and keeps the width. |
| **Status pill** | Inline-flex, 4×10 padding, radius 999, Small 13/500, 6px dot then word. | Tones: ok, warn, err, info, neutral (mapping in section 3). |
| **Text field** | Label (14/500) above a 44px input (radius 10, 1px field-border, field-bg, 16px text, 14px padding). Hint or error goes below in Small. | Default, focus (2px accent ring), error (2px err-text border plus message, `aria-invalid`, `aria-describedby`), disabled. |
| **Select** | Same box as the text field with a chevron. Use a native `<select>`. | Same as text field. |
| **Segmented control** | Track is `field`, radius 10, 4px padding. Options are 36px tall, radius 8, and never wrap (`white-space: nowrap`); the selected option has a `surface` fill. Use `role="radiogroup"`. | On phones the track scrolls sideways if it overflows. |
| **Card** | `surface`, 1px `border`, radius 18, 24px padding (16 on phone), 16px gap. Optional header row: Heading title on the left, quiet action on the right. | — |
| **Stat tile** | A card with a muted Small label, a Stat number and a muted Small sub-line. | Loading shows a skeleton bar. |
| **Table** | Inside a card. Header row is Small muted. Rows have a 1px top border, 14px vertical padding and Body text. Numbers are right-aligned and tabular. Primary cell is two lines (Body strong name plus Small muted sub). | Hover row is `field` at 50%. Empty shows an empty-state row. Below `md` it becomes a **card list** (section 4.4). |
| **Banner** | Radius 12, 12×16 padding, tone bg plus tone text, 18px icon. Use `role="status"`; errors use `role="alert"`. | Tones: info, warn, err, ok. |
| **Nav item** | 44px, radius 10, 12px padding, 20px icon, Body. | Current: `accent-soft` fill, `link` text, weight 600, `aria-current="page"`. |
| **Tab bar item** (phone) | 64 wide, 49 tall, 24px icon over a 10/500 label. | Current is the `accent` icon and label. Others are `muted`. |
| **Sheet / drawer** | Phone: bottom sheet, radius 20 on top, drag handle, max 90vh. Desktop: right-side panel or dialog. | Focus trap; Esc closes. |
| **Empty state** | Centred in a card: 40px muted icon, Body strong line, Small muted line, one button. | — |
| **Skeleton** | `field` blocks, radius 8, with a 1.2s opacity pulse (off for reduced motion). | — |
| **House scene** | Section 6. | 12 cases. |
| **Bar chart** | Plain SVG. Bars are `bar-dim`, and the latest or hovered bar is `accent`. Axis labels are Small muted. No gridlines except the baseline. | Every bar has a `<title>` tooltip. A `figcaption` describes the trend for screen readers. |

> **TL;DR:** About 15 small components, all built from the tokens. Buttons, inputs and tabs are at least 44px. Tables turn into cards on phones.

---

## 3. Status mapping (one source of truth)

Put this in `src/lib/status.ts` and use it everywhere.

**Device status pill.** When several apply, the first match wins:

| Priority | Condition (from DB) | Pill |
|---|---|---|
| 1 | `DEVICE.Status = 'retired'` | neutral "Retired" |
| 2 | Latest `DEVICE_VERIFICATION.Result = 'rejected'` | err "Rejected" |
| 3 | No verification row yet | warn "Pending" |
| 4 | `Status = 'online'` | ok "Online" |
| 5 | `Status = 'offline'` | neutral "Offline" |

On the Devices table, Status and Verification are two separate columns. The priority list above is for places that show only one pill (house scene captions, overview device list, phone cards).

**Other pills:**

- Payment: `pending` → warn "Pending", `paid` → ok "Paid", `failed` → err "Failed".
- Interval: `upcoming` → neutral, `active` → info, `cleared` → info "Cleared", `settled` → ok.
- Dispatch command: `discharge` → info "Discharge", `curtail` → neutral "Curtail", `charge` → info "Charge".
- Operator access: `full` → ok "Full access", `view_only` → neutral "View only".
- Account: active → ok, deactivated → neutral.

> **TL;DR:** One file decides which pill shows. A retired device beats a rejected one, which beats a pending one, which beats online or offline.

---

## 4. Layout and responsive behaviour

### 4.1 Breakpoints (Tailwind defaults)

| Name | Width | Shell | Content |
|---|---|---|---|
| phone | < 768 (`md`) | Top bar plus bottom tab bar | 1 column, tables become card lists, side panels become full pages or sheets |
| tablet | 768–1023 | 72px icon-only sidebar rail | 1–2 columns, tables stay tables (scroll sideways if needed) |
| desktop | 1024–1279 (`lg`) | Full 248px sidebar | Main column; side panels stack under their table |
| wide | ≥ 1280 (`xl`) | Full sidebar | Side panels sit beside their table; the Overview right rail shows |

The main content max width is 1200 at `xl` (Overview can go to 1320 because of the rail), centred in the space next to the sidebar. Page padding is 16 on phone, 24 on tablet and 40×36 on desktop.

### 4.2 App shell

**Desktop and wide (≥ 1024):**

- Left sidebar, 248 wide, `sidebar` bg, 1px right border, full height and sticky.
- Top of the sidebar: Logo plus "GridPool".
- Then the nav items.
- Then a spacer.
- Bottom of the sidebar: theme toggle ("Dark mode" / "Light mode" with a moon or sun icon), user block (36px initials circle in `accent-soft`, name, role line such as "Owner" or "Operator · view only") and "Sign out".

**Tablet (768–1023):** The sidebar collapses to a 72-wide rail with icons only. Each item gets a tooltip and `aria-label`. The logo is on top and the toggle and avatar are at the bottom.

**Phone (< 768):**

- **Top bar:** 52 tall, `sidebar` bg, sticky, with a bottom border. It holds the Logo, the page title (Body strong) and the theme toggle (44px button). The page `h1` still renders in the content, so the top bar title only fades in after scrolling past the `h1`.
- **Bottom tab bar:** fixed, `sidebar` bg, top border, 49 tall plus `env(safe-area-inset-bottom)`. It has five slots:
  - Owner: **Overview, Sites, Devices, Payments, More**.
  - Operator: **Overview, Verify, Intervals, Payouts, More**.
- **More** opens a bottom sheet:
  - Owner sheet: Dispatches, Profile.
  - Operator sheet: Portfolios, Reports, Operators, Profile.
  - Both sheets also have the theme toggle, the user block and Sign out.
- The content gets `padding-bottom: calc(49px + env(safe-area-inset-bottom) + 16px)` so the last item is never hidden.
- Add `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.

> **TL;DR:** Wide screens get the full sidebar, tablets get an icon rail, and phones get a top bar plus an iPhone-style bottom tab bar with "More" for the rest.

### 4.3 Page header

The header has an optional Small muted eyebrow, then the `h1` (Title), with primary actions on the right.

On phones, the actions drop below the title. A single primary action goes full width. Two actions share one row, 50/50.

### 4.4 Tables on phones

Below `md`, every `<Table>` renders as a list of cards, using one `columns` config with a `mobile` role per column:

| Column role | Where it goes in the phone card |
|---|---|
| `title` | Top-left, Body strong (plus its sub-line in Small muted) |
| `status` | Top-right pill |
| `meta` | Joined with " · " on one Small muted line |
| `value` | Right-aligned Stat-ish 17/600 on the last line |
| `action` | Full-width secondary button at the bottom, or the whole card is a link with a chevron |
| `hide` | Not shown on phones |

Cards are 16px apart, with 16px padding and radius 18. A filter segmented control stays above the list and scrolls sideways if needed.

### 4.5 Side panels on phones

Device detail, payment trace, the verification decision and interval offers are side panels on `xl` and stack under the table on `lg`.

On phones, tapping a row opens the panel as a **full page with a back button** (pushed route, e.g. `/owner/devices/:id`). Don't use a sheet for these, because they hold forms and charts and need the whole screen. Destructive actions in them (Retire, Reject) open a confirm sheet.

### 4.6 Forms on phones

- Forms are single column, and fields are full width.
- 16px input text and the right `type` / `inputmode` / `autocomplete`. For example, `email` plus `autocomplete="email"`, postal code with `autocapitalize="characters"`, and kW with `inputmode="decimal"`.
- The primary submit sits in a sticky bottom action bar above the tab bar (surface bg, top border, full-width primary button). Cancel goes in the top-left as a quiet button.
- Show validation messages under each field. On submit, focus moves to the first error.

### 4.7 Touch

- All targets are ≥ 44×44, including table row actions and the pill-like filters.
- Never rely on hover. Anything shown on hover (chart values, tooltips) is also reachable by tap or focus.
- Leave 8px or more between adjacent tappable items.

> **TL;DR:** On phones, tables turn into cards, detail panels turn into their own pages with a back button, forms get a sticky Save button at the bottom, and everything is big enough to tap.

---

## 5. Screens

The mockups show each of these at 1440 in light and dark. "Phone" notes describe the < 768 layout.

### 5.1 Landing `/`

- **Top bar:** Logo, then Owner sign in and Operator sign in links on the right.
- **Hero (2 columns at `lg`):** On the left, a Display headline ("Your home battery can earn while you sleep."), Body muted support text, and the primary "Create owner account" plus secondary "Sign in" buttons. On the right, the house scene in its "Solar + battery + EV" case on an `accent-soft` card with radius 24.
- **Three-step explainer:** Register a device → An operator verifies it → GridPool dispatches it and pays you. Each step is a card with an icon.
- **Footer:** a small muted line.
- **Phone:** stacked, with the scene under the buttons. Buttons are full width.

### 5.2 Owner sign in `/login/owner`

- **Desktop:** two panes.
  - The left pane (`accent-soft` bg) has the Logo, a Display pitch and the line-drawn house/battery/grid scene.
  - The right pane centres a 400-wide card with the "Owner sign in" title, Email, Password (show/hide toggle), a full-width primary "Sign in", a "New here? Create an account" link and a muted "Operator? Sign in here" link.
- **Error:** an err banner above the fields saying "That email and password don't match an active owner account." Keep the email filled in and clear the password.
- **Phone:** the left pane is hidden. The page shows the logo and wordmark centred at the top, then the card with no border, edge to edge with 16px padding.

### 5.3 Operator sign in `/login/operator`

Same layout as the owner sign in, with these differences:

- The left pane is plain `sidebar` bg with a short muted line ("For GridPool staff").
- The title is "Operator sign in".
- There is no signup link, just "Owner? Sign in here".
- The error copy says "active operator account".

### 5.4 Owner signup `/signup/owner`

This is one card, 640 max width, in three numbered sections:

1. **About you:** first name, last name, email, password (hint: 8+ characters), phone (optional).
2. **How should we pay you?** A segmented control: e-Transfer / Direct deposit / Cheque. Muted: "You can change this later in Profile." There are no account fields.
3. **Your first site:** a segmented control (Residential / Commercial), then street address, city, province select and postal code.

The submit button is "Create account". This creates USER + OWNER + SITE + OWNS in one request.

**Phone:** single column with a sticky submit button.

### 5.5 Owner Overview `/owner` (version "D": hero plus right rail)

- **Header:** an eyebrow with the date ("Thursday, December 10") and the `h1` "Good afternoon, {first name}".
- **Main column:**
  1. **Your home** hero card (radius 24). On the left, the house scene (section 6) on `accent-soft`, 560×260 max and scaling down. On the right, the readout:
     - a status line ("Sending to the grid" / "Idle" / "Waiting for verification" ...);
     - one row per drawn device with its name and pill (Discharging 5.0 kW / Paused / Online / Pending);
     - battery SoC as "78% charged".
     - With several sites, a site picker (select of "street, city") sits in the card header. It defaults to the site with the most online devices.
  2. **Stat row (3 tiles):** "Earned this month" (sum of paid plus pending this month), "Energy delivered" (kWh in the last 30 days, from readings during dispatched intervals), "Devices" ("3 online", with sub "1 waiting for verification").
  3. **Earnings:** a bar chart of the last 6 months from OWNER_EARNINGS / PAYMENT by month. The current month is `accent`. The "View payments" link goes to Payments.
- **Right rail (`xl`, 360 wide):**
  - **Recent dispatches:** the last 5, each showing the interval time, device, command pill and target. "View history" goes to Dispatches.
  - **Devices:** a compact list with priority pills. "See all" goes to Devices.
  - **Pending payments:** count, total and a link.
- **Below `xl`:** the rail cards drop under the main column in a 2-column grid at `lg`, and 1 column on phone.
- **Empty (no devices or all retired):** the scene shows the empty case, the hero shows "Add your first device" (primary), and the stats show "—" with muted subs.
- **Phone:**
  - The hero becomes vertical (scene on top at full width with a 16:7 aspect, readout below).
  - The stats become a horizontal scroll-snap row of 3 tiles (each 80% of the width), so they don't add 3 rows of height.
  - The chart shows 6 bars at full width.

### 5.6 Owner Sites `/owner/sites`

- **Header:** "Sites", with the sub "3 sites" and the action "Add site".
- An info banner: "You must keep at least one site. GridPool blocks removing your last one."
- **Site cards** in a grid of 2 columns at `xl` and 1 below. Each card shows:
  - the street (Body strong), with "city, province · postal" muted underneath;
  - a type pill (Residential / Commercial);
  - its device list (name plus priority pill);
  - the buttons "Add device here" (secondary) and "Remove site" (danger).
  - Remove is disabled with a reason line when the site has devices, or when it is the last site.
- **Add a site card (form):** type segmented control, street, city, province, postal, then "Add site".
- **Phone:** the "Add site" form opens as a full page. The cards stack.

### 5.7 Owner Devices `/owner/devices`, plus Register `/owner/devices/new`

- **Header:** "Devices", with the sub "6 devices across 2 sites" and the primary "Register device".
- A rejected banner for each rejected device, quoting the operator note.
- **Filter segmented control:** All / Online / Offline / Pending / Rejected / Retired.
- **Table columns:**
  - Device (name plus serial);
  - Type (type plus specs, e.g. "Battery · 13.5 kWh · 78% charged · 5.0 kW");
  - Site (street);
  - Status (Online/Offline pill);
  - Verification (Approved/Pending/Rejected pill);
  - Portfolio (name or "Not enrolled" or "—");
  - Action ("Turn on" / "Turn off", disabled unless approved).
  - Phone roles: Device = title, Status = status (priority pill), Type and Site = meta, Action = action.
- **Device detail panel** (row click):
  - Header: name, serial and pills.
  - Spec stat tiles: battery charge and rated power, solar peak and panel count, EV max kW and bidirectional yes/no.
  - **Readings chart:** hourly Power_kW for the last 24 h as an SVG bar or line chart, then a table of the latest readings (Hour ending, Power, Energy, Interval).
  - Verification history with notes.
  - Buttons: "Turn off/on" and "Retire device" (danger, with a confirm that explains it can't be undone and that history is kept).
  - Phone: this panel is the full page `/owner/devices/:id`.
- **Register page:**
  1. Type picker: three selectable cards (Battery / Solar array / EV charger), each with an icon, like radios.
  2. Common fields: name, serial, site select, rated power kW.
  3. Fields for the chosen type:
     - battery: capacity kWh and current charge %;
     - solar: panel count and peak kW;
     - EV: max charge kW and a bidirectional switch.
  - Then an info banner: "New devices start offline. An operator checks the details before the device can join a portfolio."
  - Phone: the type cards stack and the submit button is sticky.

### 5.8 Owner Dispatches `/owner/dispatches` (new route and nav item)

Nav order: Overview, Sites, Devices, **Dispatches**, Payments, Profile.

- **Header:** "Dispatches", with the sub "What GridPool told your devices to do, and what they delivered" and a range segmented control (7 days / 30 days / All).
- **Stat tiles:** Dispatches count, Delivered kWh, Curtailed count.
- **Table columns:**
  - Interval (# plus time range);
  - Device;
  - Command pill;
  - Target kW (right);
  - Delivered kWh (right, the sum of readings in the interval);
  - Pool price $/MWh (right);
  - Interval status pill.
- A muted footnote explains what Delivered and Curtail mean.
- **Phone:** title = Device, status = Command, meta = Interval time and Interval status, value = Delivered.

### 5.9 Owner Payments `/owner/payments`

- **Stat tiles:**
  - "Total paid", from OWNER_EARNINGS;
  - "Pending";
  - "Payout method", with a "Change" link to Profile.
- An err banner if any payment failed: "One payment failed (Nov 28). Check your payout method. An operator will retry it."
- **Table columns:** Settled (date), Interval (# plus time), Amount (right), Status pill, Paid on, and a "Trace" quiet button.
- **Payment trace panel:**
  - the amount;
  - the formula as a stacked list: "Delivered 9.7 kWh ÷ 1000 × pool price $142.30/MWh × your share 85% = $1.18";
  - a per-device table (Device, Delivered, Share).
- **Phone:** title = Interval, status = Status, value = Amount, meta = Settled. Tapping a card opens the trace as a full page.

### 5.10 Profile `/profile` (owner and operator)

- **Your details:** first name, last name, email and "Save changes".
- **Phone numbers:** a list with Remove (quiet), plus an add field and button.
- **Payout method** (owners only): segmented control, then "Save payout method".
- **Danger zone:** a card with the deactivate copy ("All your devices are retired and removed from portfolios. History and payments are kept.") and a danger "Deactivate account" button. The confirm dialog asks the user to type DEACTIVATE.
- Desktop shows 2 columns. Phone shows 1 column.

### 5.11 Operator Overview `/operator`

- **Header:** greeting, with the sub "Operator overview · full access" (or view only).
- **Stat tiles (4):**
  - Waiting for verification;
  - Online capacity kW;
  - Current interval (# plus status);
  - Pending payouts $.
- **Cards:**
  - "Needs attention" (verification queue preview);
  - "Capacity by portfolio" table (Portfolio, Online devices, Capacity);
  - "Current interval" summary.
- **Phone:** the stats become a 2×2 grid and the cards stack.

### 5.12 Operator Verify `/operator/verifications`

- **Header:** "Verify devices", with the sub "Devices with no check yet, or whose latest check was a rejection".
- **Queue table:** Device (name, type, serial), Owner, Latest result (pill or "Not checked"), and "Review".
- **Decision panel:**
  - Device specs as a definition list.
  - The owner and site.
  - A duplicate-serial warning banner when one applies.
  - Previous checks with their notes.
  - The Notes textarea, which is **required for a rejection**: the Reject button stays disabled until a note is entered, with the hint "Tell the owner what to fix".
  - Buttons: "Approve" (primary) and "Reject" (danger).
- **view_only operators:** the panel is read-only, the action buttons are hidden, and a neutral banner says "View-only access. Ask a full-access operator to verify." The same rule applies to every operator action below.
- **Phone:** queue cards, and the review opens as a full page with the actions in the sticky bottom bar.

### 5.13 Operator Portfolios `/operator/portfolios`

- **Table:** Portfolio, Created, Online devices, Capacity kW, and "Manage".
- **Manage panel:**
  - enrolled devices (Device, Owner, Remove);
  - an "Enroll a device" table of approved, unenrolled devices (Device, Owner, Current portfolio, Enroll).
  - Enrolling a device that's in another portfolio ends that enrollment (End_date) and says so in the confirm.
- **"New portfolio":** a name field.
- **Phone:** cards, and Manage opens as a full page.

### 5.14 Operator Intervals `/operator/intervals`

- **Table:** Interval #, Time (start–end), Status pill, Offers count, Pool price.
- **Interval panel:**
  - the status stepper upcoming → active → cleared → settled, with the current step in `accent`;
  - an offers table (Portfolio, Offered kW, Offer price, Dispatched yes/no, Dispatch);
  - "Set pool price" (cleared only);
  - "Settle interval" (cleared only), with a confirm that lists the payments it will create.
- **"New interval":** start time, with the end fixed at +1 h.
- **Phone:** cards, and the panel opens as a full page. The stepper becomes a vertical list.

### 5.15 Operator Payouts `/operator/payouts`

- **Header action:** "Pay all pending · $184.20" (primary, confirm first).
- **Stat tiles:** Pending, Paid this month, Failed.
- **Filter segmented control:** Pending 38 / Paid / Failed 1 / All.
- **Table:** Owner, Interval, Portfolio, Amount, Status, Paid on.
- A muted footnote explains what "Pay all" does.
- **Phone:** title = Owner, status = Status, value = Amount, meta = Interval. The header action becomes a full-width button under the title.

### 5.16 Operator Reports `/operator/reports`

- A range segmented control.
- **Stat tiles:** Online capacity, Delivered vs offered, Revenue, GridPool fee.
- **Charts (SVG):** delivered kWh per day (bars) and capacity by device type (a horizontal stacked bar with a legend).
- A revenue table: Interval, Portfolio, Total revenue, Paid to owners, GridPool fee.
- "Export CSV" (secondary).
- **Phone:** the charts go full width and the table becomes cards.

### 5.17 Operator accounts `/operator/operators`

- **Table:** Name, Job title, Access pill, Account pill.
- **"Add operator" card (full access only):** first name, last name, work email, temporary password, job title (optional), and an Access segmented control (View only / Full).
- **Phone:** cards, and the form opens as a full page.

> **TL;DR:** There are 18 screens. Each one is header + stats + table/cards + optional detail panel, using the same parts. On phones every one collapses the same way.

---

## 6. House scene ("Your home")

An inline SVG (viewBox `0 0 560 260`), drawn as a React component `<HomeScene devices={…} dispatch={…} />`. The full SVG source is in the mockup files (`Owner-Dashboard-Hero-Rail.dc.html`). Port it into JSX and swap the `{{holes}}` for props and CSS variables.

### 6.1 What's always drawn

- A ground line.
- A tree: a single-line trunk, an ellipse canopy and a few centred thin branches.
- The house: walls, roof, chimney, two windows, and a door resting on the ground line.
- A cloud.
- A utility pole with a cross-arm, wires and a transformer. The pole stands for "the grid".

### 6.2 Device pieces (drawn only if the site owns one that isn't retired)

| Piece | Shown when | Drawing |
|---|---|---|
| Solar | site has a SOLAR_ARRAY | Panel on the roof, plus the sun |
| Battery | site has a BATTERY | Battery at x 272 beside the house. Fill height = SoC: `h = round(48 × soc/100)`, `y = 224 − h` |
| EV | site has an EV_CHARGER | Charger post (device colour) plus a neutral car (same wall and roof colours as the house) |

### 6.3 Colour and motion rules

- **Device colour:**
  - `accent` when the device is online and approved;
  - `device-off` grey (`#8E8E93`) when it is offline, pending or rejected.
  - If every drawn device is grey, the scene background becomes `field` instead of `accent-soft`.
- **Flow lines** are dashed `accent` curves from the device to the pole, animated with `stroke-dashoffset` (1.2 s linear, infinite, off under reduced motion). Draw them **only** when the device has a DISPATCHED row in the currently active interval:
  - Solar or battery with `discharge` → a flow line.
  - EV with `discharge` (bidirectional) → a flow line.
  - EV with `curtail` → **no line**, and a pause badge on the charger instead.
- **Never** draw device-to-device flows (solar → battery, battery → car). The schema doesn't record them.
- **Accessibility:** `role="img"` plus an `aria-label` sentence built from the readout, e.g. "Battery 78% charged and sending to the grid. Car charging paused."

### 6.4 The 12 cases to test

The preview is in `home-scene-device-cases.png` and on the Explorations page of the mockups.

| # | Case | Expected result |
|---|---|---|
| 1 | Solar + battery + one-way EV, dispatched | Solar and battery lines, EV paused |
| 2 | Solar + battery, dispatched | Two lines |
| 3 | Battery + one-way EV, dispatched | Battery line, EV paused |
| 4 | Battery + bidirectional EV, dispatched | Two lines |
| 5 | Battery only, dispatched | One line |
| 6 | One-way EV only, dispatched | EV paused, no lines |
| 7 | Solar only, dispatched | One line |
| 8 | Idle (no active interval) | Green devices, no lines |
| 9 | Waiting for verification | Grey battery, idle background |
| 10 | Rejected | Grey, and the readout quotes the note |
| 11 | All offline | Grey devices, "Switch them back on from Devices" |
| 12 | No devices or all retired | House, tree and pole only, plus "Add device" |

**Phone:** the SVG scales with `width: 100%; height: auto`. Below 400px, hide the cloud and the far-left tree so the devices stay large enough to read.

> **TL;DR:** The drawing shows only what the site really has. Green means working and grey means not. Moving lines go only from a device to the pole, and only while it's actually being dispatched.

---

## 7. Copy and formats

- **Tone:** sentence case, short, plain. Use "Turn on" rather than "Activate".
- **Money:** `$1,942.55` in CAD with no currency code.
- **Power:** `5.0 kW` (1 decimal). **Energy:** `48.6 kWh`. **Price:** `$142.30/MWh`.
- **Dates:** `Dec 9, 7:10 PM`. Intervals: `Dec 9, 5:00 to 6:00 PM`. Use the user's local time zone.
- **Sites:** always `street, city`, never a made-up name.
- **Errors** say what happened and what to do, e.g. "This site has a device on it, so it can't be removed."
- An empty value is "—" in tables.

## 8. Data mapping cheat sheet

| UI | Source |
|---|---|
| Device pills | `DEVICE.Status` plus the latest `DEVICE_VERIFICATION` (section 3) |
| Battery % | `BATTERY.State_of_charge` |
| "Sending to grid" | `DISPATCHED` rows for the device in the interval with status `active` |
| Delivered kWh | Sum of `READING.Energy_kWh` (hour-ending) within the interval |
| Earnings totals | `OWNER_EARNINGS` view |
| Payment trace | kWh ÷ 1000 × `pool price` × `revenue share %` |
| Payout method | `OWNER.Payout_method` ∈ direct_deposit, e_transfer, cheque |
| Operator permissions | `OPERATOR.Access` ∈ view_only, full. view_only hides every write action |

## 9. Build order (matches Track A)

1. Tokens + `index.css` + theme toggle.
2. Shell (sidebar, rail, top bar, tab bar, More sheet).
3. `ui/` components.
4. Owner sign in, operator sign in, signup.
5. Sites, then Devices + Register + detail, then Verify, then Dispatches, then Payments, then Overview.
6. House scene + its 12 cases.
7. Operator screens (Track B).

Check each screen at **1440, 1024, 768 and 390** wide, in light and dark, before its PR.

> **TL;DR:** Build the foundation first (tokens, shell, components), then go screen by screen in the same order as the Track A steps, checking 4 widths and both themes each time.
