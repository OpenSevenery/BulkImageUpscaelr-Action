# Bulk Image Upscaler CLI (Docker)

Lightweight Alpine-based Docker image for [Bulk Image Upscaler](https://www.bulkimageupscaler.com/) — inspect local JPG, PNG, and WebP headers offline for 4K/8K/300-DPI scale planning, and batch upscale images in CI/CD or server pipelines using a Personal API Key.

- **Supported platforms**: `linux/amd64`, `linux/arm64`
- **Base image**: `node:20-alpine` (runs as non-root `node` user)

## Quick Start

### 1. List all active AI upscaling modes

```bash
docker run --rm YOUR_DOCKERHUB_USER/bulk-image-upscaler modes
```

### 2. Calculate 4K scale factors offline (no API key required)

```bash
docker run --rm \
  -v "$PWD:/workspace" \
  YOUR_DOCKERHUB_USER/bulk-image-upscaler plan ./photo.jpg --target 4k
```

Prefer an interactive browser calculator? Try the [4K image upscaler](https://www.bulkimageupscaler.com/4k-image-upscaler) or the [online resolution scaler](https://www.bulkimageupscaler.com/resolution-scaler).

### 3. Batch upscale images with your Personal API Key

Create an account on [Bulk Image Upscaler](https://www.bulkimageupscaler.com/) (new accounts receive 10 free credits), then generate a Personal API Key (`biu_live_...`) in **Dashboard → Personal API Keys**.

```bash
docker run --rm \
  --user "$(id -u):$(id -g)" \
  -e BULK_UPSCALER_API_KEY="biu_live_..." \
  -v "$PWD:/workspace" \
  YOUR_DOCKERHUB_USER/bulk-image-upscaler upscale ./input/*.jpg --mode standard --scale 2 --out ./upscaled
```

> Note: `--user "$(id -u):$(id -g)"` ensures output files written to `./upscaled` are owned by your host user on Linux.

## Credits & Plans

API calls use your account credit balance and plan batch limits. Review [credit plans & pricing](https://www.bulkimageupscaler.com/pricing) for monthly plans and permanent credit packs.

## License

MIT
