import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import type { Connect } from "vite";

const workspaceRoot = resolve(__dirname, "..");

/**
 * 为 HLS 流媒体文件补充正确的 Content-Type，并在生产预览时给出可缓存响应头：
 * - .m3u8 -> application/vnd.apple.mpegurl（Safari 原生 HLS 需要）
 * - .ts   -> video/mp2t（分段文件；默认被 sirv 当成 text/javascript）
 */
function hlsStaticHeaders(): Plugin {
  const HLS_TYPES: Record<string, string> = {
    ".m3u8": "application/vnd.apple.mpegurl",
    ".ts": "video/mp2t",
  };

  const applyTo = (middlewares: Connect.Server, cacheable: boolean) => {
    middlewares.use((req, res, next) => {
      const pathname = (req.url ?? "").split("?")[0].toLowerCase();
      const mimeEntry = Object.entries(HLS_TYPES).find(([ext]) => pathname.endsWith(ext));
      if (!mimeEntry) {
        return next();
      }
      const [ext, mime] = mimeEntry;

      // sirv 在 writeHead 时会覆盖 setHeader 设置的类型，这里包装 writeHead，
      // 保证 .m3u8 / .ts 一定带正确的 Content-Type。
      const writeHead = res.writeHead.bind(res);
      res.writeHead = ((statusCode: number, statusMessage?: unknown, headers?: unknown) => {
        if (typeof statusMessage !== "string") {
          headers = statusMessage;
          statusMessage = undefined;
        }
        const merged = headers ? { ...(headers as Record<string, unknown>), "Content-Type": mime } : undefined;
        return writeHead(statusCode, statusMessage as string | undefined, merged);
      }) as typeof res.writeHead;

      if (cacheable) {
        // 分片文件名稳定且为一次性 VOD 内容，可安全复用缓存，降低源站压力
        res.setHeader(
          "Cache-Control",
          ext === ".ts" ? "public, max-age=86400" : "public, max-age=3600",
        );
      }
      next();
    });
  };

  return {
    name: "hls-static-headers",
    configureServer(server) {
      applyTo(server.middlewares, false);
    },
    configurePreviewServer(server) {
      applyTo(server.middlewares, true);
    },
  };
}

export default defineConfig({
  plugins: [react(), hlsStaticHeaders()],
  envDir: workspaceRoot,
  publicDir: resolve(workspaceRoot, "media"),
  server: {
    port: 5173,
    strictPort: false,
    allowedHosts: [".trycloudflare.com", ".localtest.me"],
    fs: {
      allow: [workspaceRoot],
    },
  },
});
