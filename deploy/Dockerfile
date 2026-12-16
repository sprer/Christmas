FROM node:24-alpine AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM golang:1.27-alpine AS backend
WORKDIR /build/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -tags=nomsgpack -trimpath -ldflags="-s -w" -o /winter-letter .

FROM alpine:3
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 winter && mkdir /data && chown winter:winter /data
WORKDIR /app
COPY --from=backend /winter-letter /app/winter-letter
COPY --from=frontend /build/frontend/dist/build/h5 /app/web
ENV APP_ENV=production LISTEN_ADDR=:8080 WEB_DIR=/app/web DATA_DIR=/data GOMEMLIMIT=80MiB
USER winter
EXPOSE 8080
ENTRYPOINT ["/app/winter-letter"]
