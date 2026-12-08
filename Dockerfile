# Stage 1: Build the Rust -> WebAssembly engine (arrow-rs + apache-avro)
FROM rust:1.92-slim-bookworm AS wasm-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
      clang \
      llvm \
      curl \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && rustup target add wasm32-unknown-unknown \
    && curl -fsSL https://rustwasm.github.io/wasm-pack/installer/init.sh | sh

WORKDIR /app
COPY wasm ./wasm

ENV CC_wasm32_unknown_unknown=clang
ENV AR_wasm32_unknown_unknown=llvm-ar

RUN wasm-pack build wasm --release --target web

# Stage 2: Build the static frontend bundle (zero telemetry by default)
FROM node:22-slim AS web-builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
COPY --from=wasm-builder /app/wasm/pkg ./wasm/pkg

RUN npm run build

# Stage 3: Minimal static web server with strict zero-outbound CSP
FROM nginx:1.27-alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
