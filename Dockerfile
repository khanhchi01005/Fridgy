# Build một image chứa cả API (Go) và frontend đã build (React).
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM golang:1.26-alpine AS api
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -o /out/server ./cmd/server

FROM alpine:3.20
RUN apk add --no-cache tzdata ca-certificates
WORKDIR /app
COPY --from=api /out/server /app/server
COPY --from=web /web/dist /app/web
ENV STATIC_DIR=/app/web UPLOAD_DIR=/app/uploads PORT=8080 TZ=Asia/Ho_Chi_Minh
EXPOSE 8080
CMD ["/app/server"]
