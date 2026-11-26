# ReefScape 3D

Plan a reef aquascape in your browser. Move and rotate rocks in a tank built to scale, preview how the layout looks under reef lighting, and plan where each coral will go.

[Open ReefScape](https://reefscape-studio.good-pig-9925.chatgpt.site/) · [Download the 20-second Switchback video (MP4)](docs/media/reefscape-switchback-20s.mp4?raw=1) · [Feedback and roadmap](https://github.com/Fraximov/reefscape/issues) · [MIT license](LICENSE)

[![The Switchback layout in a Waterbox Cube 20, with a tall spire and a reef arch spanning two piers](docs/media/switchback-cover.jpg)](docs/media/reefscape-switchback-20s.mp4?raw=1)

<details>
<summary>Preview the build, arch tip, and correction</summary>

![The eight-rock assembly comes together, the arch tips in the stability test, and moving it 22 mm back seats it on both piers](docs/media/switchback-preview.gif)

</details>

## Try Switchback in ReefScape

Switchback fits eight rocks and three elevated pieces in a Waterbox Cube 20. In the challenge, the arch starts 22 mm forward of its stable position.

- [Editable Switchback layout](docs/examples/switchback.reefscape.json) — The finished assembly shown at the end of the video.
- [Switchback stability challenge](docs/examples/switchback-stability-challenge.reefscape.json) — The starting position that makes the arch tip.

1. Use GitHub’s **Download raw file** button on either project page, then open the file in ReefScape with **Export → Open project file**.
2. In the challenge, click **Test stability** below the viewport. Expand **1 rock may need support** to see the arch’s peak shift and rotation. Choose **Preview settled poses** to see where it lands.
3. Choose **Show edited poses**, then select **Reef Arch** in the rock list. In **Move**, set **Z position** to `-48.354` mm and press **Enter**. Run **Test stability** again to see **No significant movement**.

## From rock scan to build plan

| Workflow | What you can do |
| --- | --- |
| **Set up the tank** | Choose a tank preset or enter custom dimensions. Build with six starter rock shapes or your own scans. |
| **Use your own rock** | Import a mesh from a scanning app. Trim away the captured surface and calibrate scale from one measurement. The [iOS companion](ios/README.md) captures and exports GLB on supported LiDAR devices. |
| **Refine the scape** | Check glass and overflow clearance, test which rocks shift, and preview LED spectrum and live shadows. |
| **Plan the build** | Set a step-by-step rock build order, pin coral locations, and preview growth. Estimate water volume, dry rock, and gear. |
| **Print a support** | Generate a fitted seat for a rock in its chosen pose and export a millimeter-scale STL. |
| **Save and share** | Export a PNG share card or a portable project. Sign in on the hosted studio to sync private projects and share interactive read-only 3D links. |

## Run locally

Use Node.js 20.19 or later on the 20.x line, or Node.js 22.12 or later. The studio runs in a browser with WebGL enabled.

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
