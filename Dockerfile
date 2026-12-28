FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
# npm skips an optional package whose download fails. Without the Alpine (musl)
# compiler the build dies later and Docker keeps the bad install cached, so fail
# here instead: a failed step is not cached and the next deploy installs afresh.
RUN npm ci --no-audit --no-fund --legacy-peer-deps \
  && test -d node_modules/@next/swc-linux-x64-musl

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Bind the standalone server to all interfaces. Docker sets HOSTNAME to the
# container ID by default, and Next's server.js binds to process.env.HOSTNAME —
# without this it listens on the container-ID host only and Coolify's proxy
# can't reach it (502/504 despite the container being "Running").
ENV HOSTNAME=0.0.0.0
# Give the `app` user a real, writable HOME. The Claude Agent SDK caches its
# refreshed OAuth access token in ~/.claude/.credentials.json on each turn.
# Without a writable HOME the cache write silently fails and the next turn's
# refresh-token exchange returns 401 — surfacing as "Invalid bearer token"
# 4s into a multi-turn generation.
ENV HOME=/home/app
# Headless Chromium prints the signed PEI-Student Contract to PDF (src/lib/contract-pdf.ts).
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont font-liberation
ENV CHROMIUM_PATH=/usr/bin/chromium-browser
RUN addgroup -S app \
  && adduser -S app -G app -h /home/app \
  && mkdir -p /home/app/.claude \
  && chown -R app:app /home/app
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# The server writes its image and fetch cache here as the unprivileged user.
RUN mkdir -p .next/cache && chown app:app .next/cache
USER app
EXPOSE 3000
CMD ["node", "server.js"]
