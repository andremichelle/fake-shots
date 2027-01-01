# Fake Shots

A WebGL studio for tilted macro shots of user interfaces, with real lens blur, a focus point and a light.
Built with [Vite](https://vite.dev) and [@opendaw/lib-jsx](https://www.npmjs.com/package/@opendaw/lib-jsx).

![openDAW timeline in perspective with shallow depth of field](docs/example.jpg)

## Use

- Click the image to set the focus
- Drag to move, shift + drag to tilt, scroll to zoom
- Double-click a slider to reset it
- Drop an image or a video on the page, or choose **Open image or video**, to use your own
- Choose **Capture app window** to take a screenshot of any open app, screen or tab and use it right away
  (desktop browsers only, macOS asks once to allow screen recording for the browser)
- **Save PNG** exports up to 3840 px on the long side. With a video it becomes **Save MP4**, which renders every frame
  and keeps the sound

## Develop

```sh
npm install
npm run dev
```

`npm run build` type-checks and writes the production build to `dist`.

Every push to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`). This needs **Settings > Pages > Source** set
to **GitHub Actions** once.

## License

[AGPL-3.0-or-later](LICENSE)
