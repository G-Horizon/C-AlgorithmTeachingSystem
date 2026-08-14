import { useState } from "react";
import {
  Bot,
  Gauge,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PlayCircle,
  Settings,
  Sun,
  Trash2,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useAppSettings, type AppTheme, type DemoSpeed } from "./ThemeContext";
import { useAccountApi } from "./AccountContext";
import {
  clearSavedProviderStorage,
  loadSavedProvider,
  persistProviderSetting,
  saveProviderToBackend,
} from "./agentProvider";

const themeOptions: Array<{ value: AppTheme; label: string; description: string }> = [
  { value: "light", label: "亮色主题", description: "适合白天阅读和课堂投屏。" },
  { value: "dark", label: "暗色主题", description: "降低屏幕亮度，突出互动舞台。" },
];

const speedOptions: Array<{ value: DemoSpeed; label: string }> = [
  { value: "slow", label: "慢速" },
  { value: "normal", label: "标准" },
  { value: "fast", label: "快速" },
];

function AccountSettingsCard() {
  const {
    accounts,
    activeAccountId,
    createAccount,
    switchAccount,
    renameAccount,
    removeAccount,
  } = useAccountApi();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  return (
    <section className="settings-card" aria-labelledby="settings-account-title">
      <div className="settings-card-title">
        <UserRound size={20} />
        <div>
          <h3 id="settings-account-title">账号与进度</h3>
          <p>不同账号的学习进度互不干扰，保存在这台设备上。</p>
        </div>
      </div>

      <div className="account-list">
        {accounts.map((account) => (
          <div
            className={`account-row ${account.id === activeAccountId ? "active" : ""}`}
            key={account.id}
          >
            {editingId === account.id ? (
              <>
                <input
                  className="account-name-input"
                  value={editingName}
                  aria-label="账号名称"
                  onChange={(event) => setEditingName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      renameAccount(account.id, editingName);
                      setEditingId(null);
                    }
                    if (event.key === "Escape") {
                      setEditingId(null);
                    }
                  }}
                />
                <button
                  type="button"
                  className="account-mini-button"
                  onClick={() => {
                    renameAccount(account.id, editingName);
                    setEditingId(null);
                  }}
                >
                  保存
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="account-pick"
                  onClick={() => switchAccount(account.id)}
                >
                  <span className="account-avatar">{account.name.slice(0, 1)}</span>
                  <span className="account-pick-text">
                    <strong>{account.name}</strong>
                    <small>{account.id === activeAccountId ? "当前账号" : "点击切换"}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="account-mini-button"
                  aria-label="重命名账号"
                  onClick={() => {
                    setEditingId(account.id);
                    setEditingName(account.name);
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="account-mini-button danger"
                  aria-label="删除账号"
                  onClick={() => removeAccount(account.id)}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="account-create">
        <input
          className="account-name-input"
          placeholder="新账号名称"
          value={newName}
          aria-label="新账号名称"
          onChange={(event) => setNewName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              createAccount(newName);
              setNewName("");
            }
          }}
        />
        <button
          type="button"
          className="settings-account-create"
          onClick={() => {
            createAccount(newName);
            setNewName("");
          }}
        >
          <UserPlus size={16} />
          新建账号
        </button>
      </div>
    </section>
  );
}

function ModelSettingsCard() {
  const [apiKey, setApiKey] = useState(() => loadSavedProvider().apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(() => loadSavedProvider().baseUrl ?? "");
  const [model, setModel] = useState(() => loadSavedProvider().model ?? "");
  const [providerMsg, setProviderMsg] = useState<string | null>(null);

  const save = async () => {
    setProviderMsg(null);
    const { ok, message } = await saveProviderToBackend({ apiKey, baseUrl, model });
    setProviderMsg(message);
  };

  const clear = () => {
    clearSavedProviderStorage();
    setApiKey("");
    setBaseUrl("");
    setModel("");
    setProviderMsg("已清除本机保存的模型设置。");
  };

  return (
    <section className="settings-card" aria-labelledby="settings-model-title">
      <div className="settings-card-title">
        <Bot size={20} />
        <div>
          <h3 id="settings-model-title">模型设置（Agent 生成）</h3>
          <p>动画生成控制台的模型配置，自动保存在本机，点「保存并应用」立即推送到后端生效。</p>
        </div>
      </div>
      <label className="settings-field">
        <span>Anthropic API Key</span>
        <input
          type="password"
          value={apiKey}
          onChange={(event) => {
            setApiKey(event.target.value);
            persistProviderSetting("apiKey", event.target.value);
          }}
          placeholder="留空则用 opencode go 默认 key"
        />
      </label>
      <label className="settings-field">
        <span>API Base URL（可选，代理/中转地址）</span>
        <input
          type="text"
          value={baseUrl}
          onChange={(event) => {
            setBaseUrl(event.target.value);
            persistProviderSetting("baseUrl", event.target.value);
          }}
          placeholder="https://opencode.ai/zen/go/v1（默认）"
        />
      </label>
      <label className="settings-field">
        <span>模型</span>
        <input
          type="text"
          value={model}
          onChange={(event) => {
            setModel(event.target.value);
            persistProviderSetting("model", event.target.value);
          }}
          placeholder="opencodego/deepseek-v4-flash"
        />
      </label>
      <div className="settings-model-actions">
        <button type="button" className="settings-model-save" onClick={save}>
          保存并应用
        </button>
        <button type="button" className="settings-model-clear" onClick={clear}>
          清除已保存
        </button>
      </div>
      {providerMsg && <p className="settings-model-msg">{providerMsg}</p>}
    </section>
  );
}

export default function SettingsPage() {
  const { settings, updateSettings } = useAppSettings();

  return (
    <section className="settings-page">
      <header className="settings-page-head">
        <div>
          <p className="eyebrow">工作台设置</p>
          <h2>让学习环境更适合你</h2>
          <p>主题、侧栏和演示偏好会自动保存在这台设备上。</p>
        </div>
        <Settings size={32} aria-hidden="true" />
      </header>

      <div className="settings-grid">
        <section className="settings-card" aria-labelledby="settings-theme-title">
          <div className="settings-card-title">
            {settings.theme === "dark" ? <Moon size={20} /> : <Sun size={20} />}
            <div>
              <h3 id="settings-theme-title">颜色主题</h3>
              <p>选择课程页面和代码区的整体外观。</p>
            </div>
          </div>
          <div className="settings-choice-grid">
            {themeOptions.map((option) => (
              <button
                type="button"
                className={`settings-choice ${settings.theme === option.value ? "active" : ""}`}
                aria-pressed={settings.theme === option.value}
                key={option.value}
                onClick={() => updateSettings({ theme: option.value })}
              >
                {option.value === "dark" ? <Moon size={19} /> : <Sun size={19} />}
                <strong>{option.label}</strong>
                <span>{option.description}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="settings-card" aria-labelledby="settings-sidebar-title">
          <div className="settings-card-title">
            {settings.sidebarCollapsed ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            <div>
              <h3 id="settings-sidebar-title">导航栏</h3>
              <p>决定离开课时页面后侧栏的默认状态。</p>
            </div>
          </div>
          <button
            type="button"
            className="settings-toggle-row"
            aria-pressed={settings.sidebarCollapsed}
            onClick={() => updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
          >
            <span>
              <strong>{settings.sidebarCollapsed ? "默认收起" : "默认展开"}</strong>
              <small>{settings.sidebarCollapsed ? "需要时点击左侧图标打开导航" : "随时显示章节和工具入口"}</small>
            </span>
            <span className={`settings-switch ${settings.sidebarCollapsed ? "on" : ""}`} aria-hidden="true">
              <span />
            </span>
          </button>
        </section>

        <section className="settings-card" aria-labelledby="settings-speed-title">
          <div className="settings-card-title">
            <Gauge size={20} />
            <div>
              <h3 id="settings-speed-title">默认演示速度</h3>
              <p>互动实验开始自动演示时使用的速度。</p>
            </div>
          </div>
          <div className="settings-speed-options" role="group" aria-label="默认演示速度">
            {speedOptions.map((option) => (
              <button
                type="button"
                className={settings.demoSpeed === option.value ? "active" : ""}
                aria-pressed={settings.demoSpeed === option.value}
                key={option.value}
                onClick={() => updateSettings({ demoSpeed: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className="settings-card" aria-labelledby="settings-video-title">
          <div className="settings-card-title">
            <PlayCircle size={20} />
            <div>
              <h3 id="settings-video-title">视频偏好</h3>
              <p>控制进入视频讲解时是否自动播放。</p>
            </div>
          </div>
          <button
            type="button"
            className="settings-toggle-row"
            aria-pressed={settings.autoplayVideo}
            onClick={() => updateSettings({ autoplayVideo: !settings.autoplayVideo })}
          >
            <span>
              <strong>{settings.autoplayVideo ? "自动播放已开启" : "自动播放已关闭"}</strong>
              <small>互动课时仍会先显示交接提示</small>
            </span>
            <span className={`settings-switch ${settings.autoplayVideo ? "on" : ""}`} aria-hidden="true">
              <span />
            </span>
          </button>
        </section>

        <AccountSettingsCard />

        <ModelSettingsCard />
      </div>
    </section>
  );
}
