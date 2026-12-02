// PM2 설정. scripts/deploy.sh 가 배포 디렉터리(APP_DIR/current)로 복사한 뒤 사용한다.
module.exports = {
  apps: [
    {
      name: "chatting",
      script: "server.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      // 1GB RAM 서버이므로 메모리가 새면 자동 재시작
      max_memory_restart: "300M",
      node_args: "--max-old-space-size=256",
      env: {
        NODE_ENV: "production",
        PORT: process.env.PORT || 3000,
        // Caddy를 통해서만 접근하도록 로컬에만 바인딩
        HOSTNAME: "127.0.0.1",
        GIT_COMMIT: process.env.GIT_COMMIT || "unknown",
        DEPLOYED_AT: process.env.DEPLOYED_AT || "",
      },
    },
    {
      // 3D 전시장 방문자 위치 중계 (WebSocket). Caddy 가 /hall-ws 를 여기로 넘김. 의존성 없음, 메모리 수십 MB
      name: "hall-presence",
      script: "hall-presence/server.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "80M",
      node_args: "--max-old-space-size=48",
      env: {
        NODE_ENV: "production",
        HALL_PORT: 3001,
        HALL_HOST: "127.0.0.1",
      },
    },
  ],
};
