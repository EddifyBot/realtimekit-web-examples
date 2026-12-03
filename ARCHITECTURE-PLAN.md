# Eddify — architecture plan (from the RealtimeKit boilerplate)

Date: 2026-12-03 · Owner: Chief (plans + steers, Claude Code implements) · Approver: Anthony

## Where we are (evidence)

`react-examples/examples/default-meeting-ui` is the live dev app (tunnel-tested 2026-12-03).
Its app code is tiny — `src/App.tsx` is ~30 lines: `useRealtimeKitClient` + `<RtkMeeting>`.
Coupling found (all verifiable in-tree):

1. **Auth-in-URL**: `App.tsx` reads `?authToken=` directly; no seam for another source.
2. **Env fallback**: `import.meta.env.VITE_BASE_URL` read inline; env usage would scatter as we grow.
3. **Monolith UI**: `<RtkMeeting>` owns chat/polls/participants; customization seam unproven in-repo.
4. **Scaffolding in the specimen**: our dev join-gateway lives in the upstream example's
   `vite.config.ts` (fine as scaffolding; wrong home for product code).

So cleanup = carve a product app with 3 seams, keep the upstream tree pristine as reference.

## Target shape

```
realtimekit-web-examples/
  apps/eddify/                  # the product (new Vite app; upstream examples untouched)
    src/
      core/
        config.ts               # single zod-validated env -> AppConfig (only import.meta.env read)
        auth.ts                 # interface: getToken(role); impls: url-param/dev, worker/prod
        rtkClient.ts            # server-side RTK REST wrapper ( Workers / dev gateway share it )
        features/registry.ts    # FeaturePlugin type + registerFeatures + FeatureHost/slots
        theme.ts                # design tokens (CSS vars) fed to RtkMeeting config
      features/                 # one folder per feature; each self-contained
        notes/                  # first proof-of-seam feature (in-call notes)
      App.tsx                   # composition root only: providers + registry mount = ~1 screen
    vite.config.ts              # product config; join-gateway imported as dev-only plugin
  tools/vite-plugin-join-gateway/   # moved out of the upstream example (dev-only, env-gated)
```

## The three seams (and what I deliberately will NOT abstract)

1. **Config seam** — every env read funnels through `config.ts`; unknown var = fail fast.
2. **Auth seam** — app asks `auth.getToken(role)`; dev impl mints via the gateway, prod impl
   calls a Cloudflare Worker that owns the API token. Client never holds the global key.
3. **Feature registry** —
   ```ts
   type FeaturePlugin = {
     id: string;
     requires?: PresetCapability[];      // derived from server presets, not role strings
     onMeetingReady?(meeting: RtkMeeting): void | (() => void);
     panel?: { slot: 'sidebar' | 'stage-overlay' | 'controls'; render: ... };
   };
   registerFeatures([notes, ...]);       // one line in App.tsx per feature
   ```
   `FeatureHost` renders registered panels; core code stays ignorant of any feature.

**Not abstracted (on purpose):** features keep calling the RTK `meeting` object directly — it
is already our vendor contract; wrapping chat/polls/participants in our own ports would be
coupling cosplay with negative value. Ports exist only where a second implementation is real
(auth: dev vs worker) or required for correctness (config).

**Presets over booleans:** role-based UI comes from the RTK preset's permissions
(`group_call_host` etc.), so a "host-only" feature is data-driven; no `role === 'host'` ifs.

## Phases (each phase = verified stop, tunnel smoke-tested)

Anthony's call (2026-12-03): UI customization (theme, custom panels, branding) is explicitly LATER — the product ships Phase 1/2 on the stock `<RtkMeeting>` look; design effort goes to the seams, never to skinning.
- **P1 — scaffold** (1 Claude Code run): create `apps/eddify` (Vite + TS strict), `config.ts`,
  `auth.ts` with dev impl, move join-gateway to `tools/`, restore upstream example
  `vite.config.ts` to pristine; bump stale deps (Vite 3→current, TS 4.6→5.x) since we're
  greenfield. Accept: typecheck clean, app joins a meeting via gateway on the tunnel.
- **P2 — registry** (1 run): `FeaturePlugin` + `FeatureHost` + slots; prove the seam by
  shipping ONE real feature through it (`notes`), not a demo stub. Accept: adding a feature
  = adding a folder + 1 line; removing it leaves core untouched.
- **P3+ — product features, one PR each**: Workers auth (locks `/join` behind real sign-in),
  waiting room, recording, scheduling, AI notetaker … backlog grows with usage; each lands
  through the registry.
- **P0 hygiene** rides with P1: `npm run typecheck` script, `.nvmrc`, engines field.

## Process (Steer Claude Code)

Each phase: plan mode → 2–3 approaches → pick the one that reuses most and extends via seam
→ save approved spec → implement fresh session → real checks (tsc, vite build, tunnel smoke,
manual join) → independent review vs spec. Quality bar = the 8 evidence-backed items of
/LOC KPI. Net LOC reported as context only; never a target.
