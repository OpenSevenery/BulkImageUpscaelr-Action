FROM node:20-alpine

ARG CLI_VERSION=0.1.0

LABEL org.opencontainers.image.title="Bulk Image Upscaler CLI" \
      org.opencontainers.image.description="Zero-dependency CLI to check 4K/8K/300-DPI image scaling factors and batch upscale JPG, PNG, and WebP images via Bulk Image Upscaler." \
      org.opencontainers.image.url="https://www.bulkimageupscaler.com/" \
      org.opencontainers.image.documentation="https://www.bulkimageupscaler.com/4k-image-upscaler" \
      org.opencontainers.image.vendor="Bulk Image Upscaler" \
      org.opencontainers.image.licenses="MIT"

RUN npm install -g "bulk-image-upscaler@${CLI_VERSION}" && npm cache clean --force

WORKDIR /workspace
USER node

ENTRYPOINT ["biu"]
CMD ["--help"]
