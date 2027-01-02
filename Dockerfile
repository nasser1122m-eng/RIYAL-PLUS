# ريال بلس — production image: one process serves the API and the website.
#
#   docker build --build-arg VITE_CLERK_PUBLISHABLE_KEY=pk_live_... -t riyalplus .
#   docker run -p 5000:5000 --env-file .env -v riyalplus-storage:/app/storage riyalplus
#
# Railway / Render / Fly read this file automatically. Make sure the build-time
# variable VITE_CLERK_PUBLISHABLE_KEY is set in the service's variables, because
# the sign-in key is baked into the website at build time.

FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate

WORKDIR /app
COPY . .

RUN pnpm install --frozen-lockfile

ARG VITE_CLERK_PUBLISHABLE_KEY
ENV VITE_CLERK_PUBLISHABLE_KEY=$VITE_CLERK_PUBLISHABLE_KEY
ARG VITE_GMAIL_CLIENT_ID
ENV VITE_GMAIL_CLIENT_ID=$VITE_GMAIL_CLIENT_ID
ENV NODE_ENV=production
ENV BASE_PATH=/

RUN pnpm --filter @workspace/qaren run build \
 && pnpm --filter @workspace/api-server run build

# Uploaded images live here with the local storage driver; mount a volume on it.
RUN mkdir -p /app/storage
ENV STORAGE_DIR=/app/storage
ENV PORT=5000
EXPOSE 5000

CMD ["node", "--enable-source-maps", "artifacts/api-server/dist/index.mjs"]
