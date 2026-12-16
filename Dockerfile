# Default image for WeChat Cloud Run: one stateless Go API process.
FROM golang:1.27-alpine AS build
WORKDIR /build
ENV GOPROXY=https://goproxy.cn,https://proxy.golang.org,direct
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -tags=nomsgpack -trimpath -ldflags="-s -w" -o /winter-letter .

FROM alpine:3
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 winter
WORKDIR /app
COPY --from=build /winter-letter /app/winter-letter
ENV APP_ENV=production LISTEN_ADDR=:8080 GOMEMLIMIT=80MiB
USER winter
EXPOSE 8080
ENTRYPOINT ["/app/winter-letter"]
