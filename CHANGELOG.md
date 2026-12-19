# Changelog

## 0.1.0 — 2026-12-19

- Initial import of the code from the playground project.
- `src/display/`: the bare dot-matrix display (`DotDisplay`, `Theme`, `ColorPalette`).
- `src/ui/`: layers, compositor, window manager, bitmap fonts and `UiTheme`
  (a `Theme` extended with a `FontRegistry`).
- `demo/`: window demo, run with `npm run dev`.
- `demo/explain.html`: a "how it works" page with three live scenes (buffer, layers, dirty rectangle).
- `README.md` with screenshots generated from the demo pages (`docs/`).
- GitHub Actions workflow that builds the demo and deploys it to GitHub Pages on every push to `main`.
