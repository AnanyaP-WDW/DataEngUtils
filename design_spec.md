# DataEngUtils — Visual Design & UI Implementation Spec

## 1. Design Philosophy

The goal is to create a **native macOS feel** using web technologies (React + Tailwind CSS v4 + Tauri). The app should feel indistinguishable from a Swift-built application like DevUtils or standard Apple utilities. 

**Key Principles:**
1. **System Typography:** Use system fonts strictly (SF Pro, SF Mono).
2. **Mac Colors:** Emulate macOS light/dark mode system colors (window backgrounds, control borders, accent blue).
3. **Vibrancy & Blur:** Use subtle translucent backgrounds (backdrop blurs) on the sidebar and header to blend with the desktop.
4. **Density:** Data engineers need to see their data. Avoid oversized paddings. Keep controls compact.
5. **Simplicity:** No over-designing. Minimal borders, clear visual hierarchy, native-like focus rings.

---

## 2. Global Design Tokens (Tailwind)

### Typography
- **UI Text:** `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Monospace / Code:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`
- **Base Size:** 13px (standard macOS control size) for UI, 12px or 13px for code editors.

### Color Palette & CSS Variables
Map Tailwind classes to CSS variables that swap automatically via `@media (prefers-color-scheme: dark)` or a `.dark` class.

| Element | Light Mode | Dark Mode | Notes |
|---|---|---|---|
| **App Background** | `#ececec` | `#1e1e1e` | Main window background |
| **Sidebar / Header** | `rgba(236, 236, 236, 0.6)` | `rgba(30, 30, 30, 0.6)` | Combined with `backdrop-blur-xl` |
| **Panel / Content** | `#ffffff` | `#1e1e1e` | Where the tools live |
| **Text Primary** | `#000000` | `#ffffff` | Standard text |
| **Text Muted** | `rgba(0, 0, 0, 0.5)` | `rgba(255, 255, 255, 0.5)` | Secondary text, hints |
| **Border / Divider**| `rgba(0, 0, 0, 0.1)` | `rgba(255, 255, 255, 0.1)` | Separators |
| **Accent / Focus** | `#0066ff` | `#0a84ff` | macOS default blue accent |
| **Control Bg** | `#ffffff` | `rgba(255, 255, 255, 0.1)` | Inputs, dropdowns |
| **Button Bg (Default)**| `rgba(0, 0, 0, 0.05)`| `rgba(255, 255, 255, 0.1)` | Native push button feel |

### Shapes & Shadows
- **Border Radius:** `6px` for small controls (inputs, buttons), `8px` for larger panels.
- **Focus Rings:** `ring-2 ring-[var(--accent)] ring-offset-0 outline-none`
- **Shadows:** Very subtle. `shadow-sm` for dropdowns, heavier shadows for modals.

---

## 3. Core Component Specs

### 3.1 App Shell (Layout)
- **Title Bar:** Tauri overlay title bar (no custom drawn buttons, let macOS handle traffic lights).
- **Sidebar:** Fixed width (e.g., 250px), `backdrop-blur-2xl`, lists tools in categories. 
- **Active State in Sidebar:** Rounded rectangle (`rounded-md`) with accent blue background and white text when selected.

### 3.2 Form Controls (Inputs, Selects, Buttons)
- **Inputs & Dropdowns:** 
  - Height: `28px` (matches macOS).
  - Border: 1px solid `var(--border)`.
  - Focus: macOS blue halo.
- **Buttons (Primary):** Solid blue background, white text.
- **Buttons (Secondary):** Transparent or slight gray background, border, primary text.

### 3.3 Editor (CodeMirror)
- **Theme:** Create a custom light/dark theme mimicking Xcode or native text views. No heavy borders. 
- **Line Numbers:** Muted text, subtle border separating line numbers from code.
- **SplitPane:** 1px vertical divider with a slightly wider, transparent hit-area for resizing. Hover state changes cursor to `col-resize`, but keeps visual changes minimal.

### 3.4 Empty States & Drop Zones
- **FileDropZone:** Dashed border, icon in center. Changes to solid accent border + light accent background on drag-over.

---

## 4. Agent Execution Milestones

These milestones are designed for an AI agent to execute iteratively. Do not proceed to the next milestone until all exit conditions of the current one are met.

### M1_UI: Base Theming & Typography
**Goal:** Setup Tailwind config, CSS variables, and global font rendering to look native.
**Scope:** `index.css`, `tailwind.config` (if v3) or standard Tailwind v4 CSS setups.
**Exit Conditions:**
- [x] UI font defaults to SF Pro / macOS system UI font.
- [x] Monospace font defaults to SF Mono.
- [x] CSS variables are defined for light and dark modes (bg, panel, text, border, accent).
- [x] App automatically switches based on `theme` state or OS preference.

### M2_UI: Native Window Shell & Sidebar
**Goal:** Restyle `App.tsx`, `Header.tsx`, and `Sidebar.tsx` to match macOS vibrancy and layout.
**Scope:** Tauri window transparency (if applicable), sidebar styling, search input.
**Exit Conditions:**
- [x] The window uses a hidden title bar (`titleBarStyle: "Overlay"` in Tauri).
- [x] Sidebar has a translucent blurred background (`backdrop-blur-xl`).
- [x] Search bar inside sidebar/header looks like a macOS spotlight/search field (rounded full, gray background).
- [x] Selected tool in sidebar has a native-looking rounded blue highlight.

### M3_UI: Standardized Form Controls & Actions
**Goal:** Ensure all buttons, selects, and inputs across tools look like macOS controls.
**Scope:** Checkboxes, Radio buttons, Dropdowns, Primary/Secondary buttons, `FileDropZone.tsx`.
**Exit Conditions:**
- [x] Buttons have a height of ~28px and 6px border radius.
- [x] Focus states show a crisp blue ring (no default browser black/orange outlines).
- [x] `FileDropZone` has a refined dashed border and clear drag-over styling.
- [x] All inputs use the defined CSS variables for backgrounds and borders.

### M4_UI: Code Editor & SplitPane Polish
**Goal:** Make CodeMirror 6 blend seamlessly into the native aesthetic.
**Scope:** `Editor.tsx`, `SplitPane.tsx`, CodeMirror custom themes.
**Exit Conditions:**
- [x] Editor backgrounds match the panel background perfectly.
- [x] CodeMirror is configured with a Light theme and Dark theme that swaps dynamically.
- [x] `SplitPane` separator is exactly 1px wide but easily grabbable.
- [x] Padding inside the editor is comfortable (e.g., 12px or 16px).

### M5_UI: Overlays, Notifications & Modals
**Goal:** Style the `ClipboardBanner`, `LicenseNudge`, and `ToolError` components natively.
**Scope:** Banners, modals, tooltips.
**Exit Conditions:**
- [x] `ClipboardBanner` spans the top with a subtle accent background and native close/action buttons.
- [x] `LicenseNudge` modal overlays the app with a dark backdrop and a stylized floating card (heavy drop shadow, rounded corners).
- [x] Error states use a subdued red/amber aesthetic rather than harsh, high-contrast colors.
- [x] All floating elements use `shadow-xl` or similar for depth.
