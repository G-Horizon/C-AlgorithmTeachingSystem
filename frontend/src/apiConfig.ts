/**
 * 统一的前端 API 根地址。
 *
 * VITE_API_BASE_URL 支持三种形态，这里统一规范化：
 *   - 空 / 未配置  → ""（同源 /api，走当前站点）
 *   - "/"          → ""（同源，聚合服务部署时用；若直接用原始 "/" 拼 `${API_BASE_URL}/api/...`
 *                     会变成 "//api/..." 协议相对 URL，host 被解析为 "api" → ERR_NAME_NOT_RESOLVED）
 *   - "https://..."→ 去掉尾部斜杠
 */
function normalizeApiBaseUrl(value: string | undefined): string {
  const v = value?.trim();
  if (!v) {
    return "";
  }
  if (v === "/") {
    return "";
  }
  return v.replace(/\/+$/, "");
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
