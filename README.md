# UI shot

A WebGL studio for tilted macro shots of user interfaces, with real lens blur, a focus point and a light.
Built with [Vite](https://vite.dev) and [@opendaw/lib-jsx](https://www.npmjs.com/package/@opendaw/lib-jsx).

![openDAW timeline in perspective with shallow depth of field](docs/example.jpg)

## Use

- Click the image to set the focus
- Drag to move, shift + drag to tilt, scroll to zoom
- Double-click a slider to reset it
- Drop an image on the page, or choose **Change screenshot**, to use your own
- **Save PNG** exports up to 3840 px on the long side

## Develop

```sh
npm install
npm run dev
```

`npm run build` type-checks and writes the production build to `dist`.

## License

[AGPL-3.0-or-later](LICENSE)
