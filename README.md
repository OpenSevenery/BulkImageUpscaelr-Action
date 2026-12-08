# Bulk Image Upscaler GitHub Action

Automatically audit JPG, PNG, and WebP assets in CI against **4K**, **8K**, or **300 DPI print** resolution targets — or batch upscale low-resolution assets using [Bulk Image Upscaler](https://www.bulkimageupscaler.com/) and your Personal API Key.

Built on the zero-dependency `bulk-image-upscaler` CLI, this composite Action works on Linux, macOS, and Windows runners and publishes a structured Markdown table directly to your GitHub Job Summary.

## Usage

### 1. Offline 4K Resolution Check on Pull Requests (No API Key Required)

Scan `public/images` on every PR and fail the check if any image is below 4K (`3840 px` long edge):

```yaml
name: Check Image Resolution

on:
  pull_request:
    paths:
      - "public/images/**"

jobs:
  check-4k:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Check assets against 4K target
        id: resolution-check
        uses: OpenSevenery/BulkImageUpscaelr-Action@v1
        with:
          command: plan
          path: public/images
          target: 4k
          mode: standard
          fail-on-low-res: "true"
```

Prefer checking dimensions interactively in the browser? Use the [4K image upscaler](https://www.bulkimageupscaler.com/4k-image-upscaler) or the [online resolution scaler](https://www.bulkimageupscaler.com/resolution-scaler).

### 2. Batch Upscale Assets on Demand with a Personal API Key

Create an account on [Bulk Image Upscaler](https://www.bulkimageupscaler.com/) (new accounts receive 10 free credits), generate a Personal API Key (`biu_live_...`) from **Dashboard → Personal API Keys**, and save it as a repository secret named `BULK_UPSCALER_API_KEY`.

```yaml
name: Batch Upscale Assets

on:
  workflow_dispatch:

jobs:
  upscale:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Upscale images with AI
        id: upscale
        uses: OpenSevenery/BulkImageUpscaelr-Action@v1
        with:
          command: upscale
          path: assets/raw
          mode: standard
          scale: "2"
          output-dir: ./assets/upscaled
          api-key: ${{ secrets.BULK_UPSCALER_API_KEY }}

      - name: Upload upscaled artifact
        uses: actions/upload-artifact@v4
        with:
          name: upscaled-images
          path: ./assets/upscaled
```

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | No | `plan` | `plan` (offline header inspection, no API key needed) or `upscale` (cloud AI batch upscaling). |
| `path` | No | `public` | File or directory path(s) to scan. Separate multiple paths with commas or newlines. |
| `target` | No | `4k` | Target long edge for `plan` mode: `4k`, `8k`, `print16x20`, or a positive pixel integer (e.g. `4096`). |
| `mode` | No | `standard` | Active mode: `standard`, `crisp`, `seedvr2`, `portrait`, `high_scale`, or `creative`. |
| `scale` | No | `""` | Optional scale factor for `upscale` mode (uses the mode default when omitted). |
| `output-dir` | No | `./upscaled` | Output directory for upscaled files (used in `upscale` mode). |
| `fail-on-low-res` | No | `false` | When `true` in `plan` mode, fail the step if any scanned image is below the target long edge. |
| `api-key` | No | `""` | Personal API key (`biu_live_...`). Always pass via `${{ secrets.BULK_UPSCALER_API_KEY }}`. Required only for `upscale`. |
| `cli-version` | No | `0.1.0` | Version of `bulk-image-upscaler` NPM CLI to run. |

## Outputs

| Output | Description |
| --- | --- |
| `checked-count` | Total number of JPG, PNG, and WebP images scanned. |
| `below-target-count` | Number of images below the target long edge (`plan` mode). |
| `upscaled-count` | Number of images successfully upscaled (`upscale` mode). |
| `credits-used` | Total account credits charged (`upscale` mode). |

## Example Step Summary

### Bulk Image Upscaler — Resolution Plan (4K (3840 px))

- **Mode**: `standard` (Standard, 1–2 cr)
- **Images checked**: 2
- **Below target**: 1

| File | Input | Status | Suggested Scale | Estimated Output |
| --- | --- | --- | --- | --- |
| hero-banner.jpg | 1200x800 | Below target | 4x | 4800x3200 (15.36 MP) |
| product-4k.png | 3840x2160 | OK | 2x | 7680x4320 (33.18 MP) |

## Plans & Credits

Cloud `upscale` runs use your account credit balance and plan batch limits. Review [credit plans & pricing](https://www.bulkimageupscaler.com/pricing) to compare monthly plans and permanent credit packs.

## License

MIT
