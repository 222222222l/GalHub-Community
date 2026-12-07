# Agentic-Galhub

Play Fog Radio from the Windows ZIP, then launch Community-Practice.cmd to rehearse publishing locally. [Chinese walkthrough](docs/COMMUNITY-PREVIEW.md).

Development priorities, dependencies, and acceptance criteria: [Development plan](docs/DEVELOPMENT-PLAN.md).

[中文](README.md) · [English](README.en.md)

A local-first visual-novel authoring workspace. Event logs preserve story and editing operations; features include branching scripts, character/asset management, a natural-language authoring assistant, media-job queues, project migration, and standalone HTML playback export. This is an evolving internal tool. A successful integration session or test count does not establish commercial production readiness.

## Architecture and capabilities

- `server/engine.mjs` owns story mutations; editors and players consume event projections.
- `server/providers.mjs` isolates language-model protocols; `server/comfy.mjs` handles media jobs, cancellation, retries, and asset persistence.
- Native Node.js ESM/DOM and file storage, without a database or frontend build step; `ssh2` is used only for the development tunnel.
- Export and replay do not call models. External failures remain explicit rather than silently substituting demonstration output.

This is an independent implementation. Commercial software used as an interaction reference is not owned by this project. See [AGENTS.md](AGENTS.md) for development constraints.

Development and assistant references: [project agent guide](agent.md), [project development skill](skills/agentic-galhub-dev/SKILL.md), and [assistant / CLI guide](docs/STUDIO-AGENT.md). The assistant supports the configured OpenAI Chat model or an explicitly selected pi model. Run live model evaluations separately against a copied workspace.

## Local startup

Node.js ≥22:

```bash
npm install
npm start
npm test
npm run check
```

Use the actual address/data directory printed at startup; the default is loopback `http://127.0.0.1:4310`. An ignored `workspace.local.json` can set the port and directory. Administrator credentials live in the local authentication directory, not Git, browser persistent storage, or exports. See [access control](docs/ACCESS-CONTROL.md) and [third-party APIs](docs/THIRD-PARTY-API.md).

## New authoring capabilities

- WebGAL source import, validation, revisioned saves, isolated official-runtime previews and standalone ZIP export. Run `npm run webgal:install` once; ordinary startup does not download a runtime. Keyframes support timeline zoom, drag/keyboard movement, snapping and undo. See [adaptation status](docs/WEBGAL-ADAPTATION-STATUS.md) and the [plan](docs/DEVELOPMENT-PLAN.md#spec-webgal) for remaining work.
- [Poster/cover layout](docs/IMAGE-LAYOUT.md) supports region prompts, character references and cropped compositions. Prompt enhancement follows the configured language model. Portrait background removal reuses the media queue, preserves originals and validates alpha output.
- The product is now **Agentic-Galhub**. Existing interchange identifiers and browser storage keys remain compatible, and existing story titles are preserved.

## Validation and limitations

[STATUS.md](docs/STATUS.md) records dated tests, live integration checks, and gaps. Fixed counts and blanket limitations in early README versions may be stale; check the latest relevant record. Mock HTTP tests validate protocols, not every real provider, media quality, or arbitrary small model. Consult feature documentation for the actual Live2D/dynamic-display scope.

Use an isolated data copy for interactive acceptance checks and protect active jobs:

```bash
node scripts/preview-copy.mjs 14320 .data-e2e --settings-from .data-e2e
```

Restart behavior follows current [AGENTS.md](AGENTS.md) and task authorization. Project packages, full story replay, and single-worldline HTML are distinct artifacts; see [project management](docs/PROJECT-MANAGEMENT.md). Model consistency, story quality, and long-term availability need independent user acceptance.

## Rights and publication

The original consumer application and Fog Radio teaching materials are licensed under [Apache-2.0](LICENSE). See [NOTICE](NOTICE) for scope and third-party exceptions. User games retain their own terms.
