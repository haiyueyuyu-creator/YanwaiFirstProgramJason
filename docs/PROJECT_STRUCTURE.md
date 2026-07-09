# Project Structure

This document explains the major files and directories in `Unspoken Forms / 言外`.

## Root Files

| Path | Purpose |
| --- | --- |
| `index.html` | Main application shell and semantic structure. |
| `styles.css` | Full visual system, layout, entrance animation, responsive styles, and interface styling. |
| `server.mjs` | Local static server and AI expression API proxy. |
| `package.json` | Project metadata, scripts, and dependencies. |
| `.env.example` | Environment variable template for local API configuration. |
| `.gitignore` | Excludes local secrets, dependencies, logs, and build outputs. |
| `NOTICE.md` | Third-party attribution for adapted code. |
| `project_summary.py` | Optional helper for quickly summarizing repository files. |

## Source Files

| Path | Purpose |
| --- | --- |
| `src/app.mjs` | Main application controller. Handles UI state, mood/metaphor selection, sound input, card/poster rendering, PNG export, and integration between modules. |
| `src/emotionCore.mjs` | Computes affect parameters, maps metaphor labels, creates fallback expression text, and builds AI prompt payloads. |
| `src/entryGate.mjs` | Entrance experience with animated mouth wall and MediaPipe face/mouth detection. |
| `src/fluidSim.mjs` | WebGL fluid simulation renderer adapted from Pavel Dobryakov's project and recolored for Yanwai. |
| `src/handInput.mjs` | MediaPipe hand/body input abstraction and gesture feature extraction. |

## Assets

| Path | Purpose |
| --- | --- |
| `assets/darkroom-cards/` | 18 metaphor-based darkroom card backgrounds used for final card export. |
| `assets/dynamic-posters/` | 18 metaphor-based poster backgrounds used for static poster export. |
| `assets/mouth-wall/` | Mouth images used in the entrance wall animation. |
| `models/` | Optional local model/demo assets. |

## Tests

| Path | Purpose |
| --- | --- |
| `tests/emotionCore.test.mjs` | Unit tests for affect mapping, fallback expression text, and AI prompt payload generation. |

## Runtime Flow

1. User enters through the mouth wall gate or skips it.
2. User selects an affective mode and metaphor.
3. User leaves multimodal signals through touch, audio, body movement, or text fragments.
4. WebGL fluid visual field reacts in real time.
5. AI API or local fallback generates three non-diagnostic expression texts.
6. The system exports:
   - a poster with AI expression text
   - a darkroom card with metaphor background, WebGL still, interaction traces, and AI expression text

## Security Notes

- Never commit `.env`.
- Never hard-code API keys in source files.
- If publishing publicly, verify the usage rights for all image assets in `assets/`.
