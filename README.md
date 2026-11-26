# ReefScape 3D

ReefScape is a free browser-based aquascape planner for reef aquariums. Start with a demo layout or build to scale with scans of your own rock.

[Open the live studio](https://reefscape-studio.good-pig-9925.chatgpt.site/) · [Feedback and roadmap](https://github.com/Fraximov/reefscape/issues) · [MIT license](LICENSE)

![ReefScape’s demo tank with a rock island and arch](public/social-preview.jpg)

## What you can do

- Start with an editable demo, pick a tank preset or enter custom dimensions, and place six procedural starter rocks.
- Import a mesh from Scaniverse, Polycam, KIRI Engine or another scanning app. Trim away the captured table surface and calibrate the remaining rock from one measured dimension.
- Check glass and overflow clearance, preview LED spectrum and shadows, and use Rapier3D to settle rocks and flag movement.
- Walk through the build order, place coral pins, and estimate water volume, dry rock and gear for the build.
- Generate a fitted support for an individual rock, preview the seat, and export a millimeter-scale STL.
- Export a PNG share card or a portable ReefScape project. The hosted studio also supports signed-in cloud projects and interactive read-only share links.
- Capture rocks on a supported LiDAR iPhone or iPad with the [iOS companion](ios/README.md) and bring the GLB into the web studio.

## Run locally

Use Node.js 22.12 or later and a browser with WebGL enabled.

```sh
npm install
npm run dev
npm run build
npm run preview
npm test
```

The editor saves the layout and scans to IndexedDB on the current device. Use the project export to carry them to another browser. Cloud sync requires the hosted studio.

## Static hosting

The local editor builds to `dist/`. Use `npm run build` and output directory `dist` for [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/). For a subdirectory build, set `VITE_BASE_PATH` to the path, such as `/reefscape/`. GitHub Pages can use the [manual deployment workflow](.github/workflows/deploy-pages.yml) once Pages is configured to use GitHub Actions.

The production studio uses the Worker in `src/server/cloudWorker.ts` for signed-in projects and share links. `npm run build:site` packages that version for an existing Sites project with an R2 binding. The static build provides the local editor and links to the hosted studio for cloud features.

Override `VITE_GITHUB_REPO_URL`, `VITE_FEEDBACK_URL` and `VITE_DONATE_URL` at build time to configure community links for a fork. Optional gear URLs live in `src/data/gearRecommendations.ts`.

## Roadmap

- PAR estimates and richer coral placement.
- Multi-rock print supports and refinements to the build-order checklist.
- A shorter mobile capture-to-import flow.

## Contributing

Open an issue with the tank dimensions, browser, steps to reproduce and a shareable project file where available. For a pull request, run `npm run build` and `npm test` and include screenshots for visual changes.

ReefScape’s source is available under the [MIT license](LICENSE).
