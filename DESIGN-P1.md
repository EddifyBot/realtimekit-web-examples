# Phase 1 approved design (spec) — 2026-12-03

Approved by Anthony's steerer (Chief). Implementation must follow this and
ARCHITECTURE-PLAN.md. No UI customization in this phase (Anthony's call: stock
`<RtkMeeting>` look; theming/panels come later).

## Approved design (from the plan-mode run, session 31c8b16e-8aa7-4d91-83cd-4919afd3bc97)

- **Layout (A1):** `apps/eddify` is a pnpm workspace member on Vite 8.4.1,
  `@vitejs/plugin-react` 6.3.1, TypeScript `~5.9.3`, React 18, zod 4, vitest 4.1
  (v5 needs Node ≥22; we run Node 20.19.2). tsconfig from the example with only
  `moduleResolution: "Bundler"`. App served at `/`, dev port 5174 strictPort
  (steerer correction 2026-12-03: 5173 stays held by the upstream example's dev server +
  live tunnel until the steerer's manual cutover; live curl checks target localhost:5174).
- **Gateway (B1):** `tools/vite-plugin-join-gateway` = workspace package
  `@eddify/vite-plugin-join-gateway`, ships TS source, no build step, `apply: 'serve'`.
  App consumes it as `workspace:*` devDependency. Code moved verbatim from
  `default-meeting-ui/vite.config.ts:8-51` except ONE behavior change: redirect uses the
  Vite base / a `redirectTo` option instead of the hardcoded `/default-meeting-ui/`
  (parity under the example's base: same Location as today).
  Everything else verbatim: RTK_* env gate, mint request, preset names, role=host check,
  302/502 responses.
- **Seams:** `core/config.ts` = pure `parseConfig(env)`, zod strict (unknown var fails fast),
  the only `import.meta.env` read. `core/auth.ts` = `getToken(role)`; dev impl: URL
  `?authToken` is consumed and stripped, else browser is redirected to
  `/join` or `/join?role=host` (no new gateway endpoint).
- **Tests:** gateway e2e against a real dev server with a fake API (guest, host,
  legacy-path parity, error responses, env-missing no-op); unit tests for config/auth;
  live curl on both roles asserting fresh distinct tokens; `git status --porcelain
  react-examples/` empty; prod build must not embed the RealtimeKit API URL.

## Steerer decisions (binding)

1. **Tunnel host:** the dev server runs behind `https://theta-reno-prozac-mills.trycloudflare.com`.
   Allowed hosts come from `EDDIFY_DEV_ALLOWED_HOSTS` (comma-separated), set at runtime;
   never a hardcoded allow-all.
2. **RTK_* env vars** (`RTK_ACCOUNT`, `RTK_APP`, `RTK_MEETING`, `RTK_TOKEN_PATH`) are
   exported in the implementation session's shell — live curl checks will pass there.
3. **ARCHITECTURE-PLAN.md** goes into the commit; it is the project requirements file.
4. **Order:** extract gateway into `tools/` first, then `git checkout`/restore the upstream
   example files so `git diff` under `react-examples/` is empty.
5. Branch `feat/eddify-p1-scaffold`, commit when checks pass, do NOT push. One feature, one PR.

## Steerer amendment (2026-12-03, OOM contingency — binding)

The machine caps this container at 2.0 GiB; full-workspace resolution OOM-killed twice.
Decision: the steerer stopped the example dev server (tunnel/cloudflared KEPT so Anthony's
URL hostname is preserved; /join 502s only during the install window). You proceed with
your option 2: install under a watchdog that measures `/sys/fs/cgroup/memory.current` and
kills its own process group at 1.6 GiB anon. If the watchdogged install FAILS TWICE, fall
back to `apps/eddify` (and tools/) as an isolated project with its own lockfile (pnpm run
inside apps/eddify; root files untouched) — amend nothing else; note the fallback in your
evidence table. After commit you stop; the steerer restarts the product app on port 5173.

## Quality bar

The 8 evidence-backed items of /LOC KPI (see ARCHITECTURE-PLAN.md §Process). Net LOC is
reported as context only — never a target, cap or cutoff.
