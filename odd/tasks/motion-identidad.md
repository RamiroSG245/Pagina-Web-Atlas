# Motion & identity pass — atlas-tec.com
Objective: remove generic "AI template" UI and add purposeful motion that tells what ATLAS does (telemetry, control, signals).
Branch: feat/motion-identidad · Delivery: ask-on-risk · Test runner: none (verify with `npx tsc -b`, `npm run build`, browser check).

## Specs
- S1 Single source of headline numbers. User: "utiliza como la ultima actualizada : +20 clientes / +69 proyectos / +20 años de experiencia / +8 años de trayectoria". All sections read `src/data/stats.ts` (`companyStats`).
- S2 Desktop nav highlights the section in view (scroll-spy).
- S3 (motion 1) Hero: replace the glass "Control Inteligente" panel and fake "Monitoreo de Carga" bar with a real mini HMI/SCADA in SVG: changing values (pressure, flow), a trend line drawing itself, a blinking status LED. Remove hero AI clichés (orange blur blob, decorative corner brackets).
- S4 (motion 2) Stat numbers count like a seven-segment display or rolling digits, once, when they enter view.
- S5 (motion 3) Services as a process line (Ingeniería → Fabricación → Programación → Puesta en marcha) with a signal travelling along it on scroll, replacing the identical 3-col card grid.
- S6 (motion 4) Argentina map. User: "podrias utilizar un mapa argentino con estos datos de las ubicaciones y trabajos realizados en cada uno. Y que hagan eso que decis de encenderse, puntitos y demas". Data from user image: Salta 1, Buenos Aires 1, Neuquén 7, Chubut 47, Santa Cruz 17. Provinces light up one by one on view, with dots/counts.
- S7 (motion 5) Buttons: no glow; press state (sinks 1–2px) and arrow nudge on hover. Shared class `.btn-press` / `.btn-arrow` in globals.css.
- S8 (motion 6) Contact form submit shows clear states (sending → sent) with a short "commissioning checklist" animation.
- S9 (motion 7) All motion respects `prefers-reduced-motion` (MotionConfig reducedMotion="user" already in App.tsx; CSS/SVG/rAF animations must check too).
- Constraint (user preference): keep the mobile layout of Hero and "Nuestra Identidad" (About collage stays 2 columns on mobile; hero buttons full width).

## Tasks
- T1 S1,S2,S7(shared class) — inline — done (c77ce04)
- T2 S3,S7(hero buttons) — delegated writer A — done (3c024dd)
- T3 S5 — delegated writer B — done (b300963)
- T4 S4,S7,S8 — delegated writer C — done (1f6a10a); S8 copy truthful only once the real /api/contact lands
- T5 S6 — inline — done (62b761f); map: Wikimedia "Argentina Blank Map.svg" CC BY-SA 3.0
- T6 S9 + browser verification — desktop 1512px verified; mobile (375px) NOT verified (window resize unavailable)

## Log
- L1 (2026-12-15) User: "quiero mejorar todo lo que denote que es UI predeterminado de AI en mi web. Agregar motion graphics donde se pueda y micro interacciones y mejorar la calidad de la web para una mejor impresión del espectador."
- L2 (2026-12-15) User approved motion criteria 1–7, asked to run with subagents, gave map data (image) and the numbers in S1.
- L3 Route: T2–T4 are independent units with disjoint files, launched in parallel (writer trigger a).
- L4 Writer C found main's contact form is fake (setTimeout); the real Resend endpoint lives in unmerged branch fix/formulario-contacto (7b03630). Needs user decision.
- L5 Browser check (desktop): HMI, process line, scroll-spy, odometer counters, map all render. Fixed: Material Symbols subset lacked lock/check/error (lock rendered as text "LOCK").
