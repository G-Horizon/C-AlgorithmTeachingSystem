/**
 * Agent 生成模型设置（provider）的共享存取：
 * - 本机持久化（localStorage）：/generate 读、/settings 编辑
 * - 后端下发：POST /api/agent/provider（写入项目根 opencode.json，serve 启动时加载）
 * API Key 属敏感信息，仅保存在本机浏览器，不会上传到任何第三方。
 */

export const PROVIDER_STORAGE_KEY = "agent.provider.settings";

export type SavedProvider = { apiKey?: string; baseUrl?: string; model?: string };

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

/** 读取本机保存的模型设置（无则空对象）。 */
export function loadSavedProvider(): SavedProvider {
  try {
    const raw = localStorage.getItem(PROVIDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as SavedProvider) : {};
  } catch {
    return {};
  }
}

/** 逐字段写入本机保存（合并已有字段）。 */
export function persistProviderSetting(field: keyof SavedProvider, value: string): void {
  try {
    localStorage.setItem(
      PROVIDER_STORAGE_KEY,
      JSON.stringify({ ...loadSavedProvider(), [field]: value }),
    );
  } catch {
    // localStorage 不可用（隐私模式 / 禁用存储）时静默降级为仅本次会话有效
  }
}

/** 清空本机保存的模型设置（含 API Key），下次打开不再自动填充。 */
export function clearSavedProviderStorage(): void {
  try {
    localStorage.removeItem(PROVIDER_STORAGE_KEY);
  } catch {
    // 忽略 localStorage 不可用的情况
  }
}

/** 把模型设置下发给后端（写入 opencode.json）。返回 { ok, message }（message 供 UI 展示）。 */
export async function saveProviderToBackend(saved: SavedProvider): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/agent/provider`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: saved.apiKey || null,
        base_url: saved.baseUrl || null,
        model: saved.model || null,
      }),
    });
    const data = (await response.json()) as { detail?: string; model?: string };
    if (!response.ok) {
      return { ok: false, message: `模型配置失败：${data.detail ?? response.statusText}` };
    }
    return { ok: true, message: `模型已配置（${data.model}）` };
  } catch (err) {
    return { ok: false, message: `无法连接后端（${API_BASE_URL}）：${String(err)}` };
  }
}
