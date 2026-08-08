# 轻量开源 OJ（Hydro）独立部署

本目录独立部署了一套轻量级开源在线评测系统 **Hydro**（v5.0.4 Community）。
**暂时不接入**现有「算法可视化演示」项目，仅作为可复用的独立基础设施；
后续需要接入时，通过 REST API 调用即可，见 [API.md](./API.md)。

## 架构

| 服务 | 容器名 | 来源 | 作用 | 端口 |
|------|--------|------|------|------|
| Web/后端 | `oj-backend` | 官方 `install/docker` Dockerfile 构建 | Hydro 主服务：Web UI、REST API、题目/用户/提交管理 | 宿主 `8088` → 容器 `8888` |
| 评测机 | `oj-judge` | 官方 Dockerfile 构建（`privileged: true`） | 编译并评测用户代码（沙箱 go-judge） | 通过 `http://oj-backend:8888/` 回连 |
| 数据库 | `oj-mongo` | `mongo:7-jammy` | 用户 / 题目 / 提交记录 | **不对外暴露端口** |

> 部署文件取自 Hydro 官方仓库 `hydro-dev/Hydro/install/docker`（backend + judge 两个 Dockerfile、entrypoint、judge.yaml、mount.yaml），
> 仅将宿主端口由默认 80 改为 **8088**（Windows 上 80/8888 常被系统保留）。

## 快速开始

```powershell
# 首次部署（构建镜像 + 启动，约 5~30 分钟）
cd oj
docker compose up -d --build

# 后续启动 / 停止 / 查看状态
docker compose up -d
docker compose stop
docker compose ps

# 浏览器访问
http://localhost:8088
```

首次启动会自动完成：
1. 创建评测机账号 `judge`（密码见 `oj/.judge_password`，随机生成），并设置其为评测账号；
2. 后端内置题目 `P1000 A+B Problem`，评测机自测通过（score 100）。

## 账号

| 账号 | 用户名 | 密码 | 说明 |
|------|--------|------|------|
| 超级管理员 | `admin` | 见 `oj/.admin_password`（随机生成） | 管理题目/用户/比赛/系统设置 |
| 评测机 | `judge` | 见 `oj/.judge_password`（随机生成） | 仅用于评测机回连，勿用于登录 UI |

> 两个密码文件均在 `oj/` 下、已被 .gitignore 排除。请妥善保管；如需更换见 FAQ。

## 数据与备份

| 路径 | 内容 |
|------|------|
| `oj/data/mongo` | MongoDB 数据（用户、题目、提交） |
| `oj/data/backend` | Hydro 运行配置（挂载到容器 `/root/.hydro`） |
| `oj/data/file` | 上传文件、题目测试数据（挂载到容器 `/data/file`） |

备份：停止容器后整体复制 `oj/data/`，或用 `docker exec oj-mongo mongodump --out /tmp/backup` 后拷出。

## 日常运维

```powershell
docker compose -f oj/docker-compose.yml logs -f oj-judge   # 看评测日志
docker compose -f oj/docker-compose.yml logs --tail 100 oj-backend
docker exec oj-backend hydrooj cli ...                     # Hydro CLI（用户/系统管理）
docker exec oj-mongo mongosh hydro --quiet --eval "..."    # 直接查库（排查用）
```

或使用本目录脚本：

```powershell
oj/scripts/start.ps1    # 启动
oj/scripts/stop.ps1     # 停止（数据保留）
oj/scripts/status.ps1   # 状态 + 评测机最近日志
```

## 安全提示

- `oj-mongo` 未设置密码（官方默认），**切勿把 27017 / 8088 暴露到公网**；
- 管理员与评测机密码为随机生成，请及时在系统设置中修改（评测机密码修改需同步 `judge/judge.yaml`，见 FAQ）；
- 若部署到服务器，建议在前面加 HTTPS 反代（Nginx/Caddy）。

## FAQ

**Q: 怎么改管理员密码？**
A: 登录 Web 后「账户设置 → 安全设置」，或用 CLI：`docker exec oj-backend hydrooj cli user setPassword 3 <新密码>`（3 为 admin 的 uid）。

**Q: 怎么改评测机密码？**
A: 1) `docker exec oj-backend hydrooj cli user setPassword 2 <新密码>`；2) 同步修改 `oj/judge/judge.yaml` 中 `password` 字段；3) `docker compose restart oj-judge`。若重置数据卷重新初始化，需同步修改 `oj/backend/entrypoint.sh` 中的密码。

**Q: 想换端口？**
A: 修改 `oj/docker-compose.yml` 中 `oj-backend` 的 `ports`（如 `"9090:8888"`），然后 `docker compose up -d`。注意 Windows 上部分端口（如 80、8888、8791-8990）可能被系统保留，换端口前先用 `netsh interface ipv4 show excludedportrange protocol=tcp` 检查。

**Q: 新增语言/编译器？**
A: 评测机内置 gcc/g++/python3/java/rust/go 等（见 `oj/judge/Dockerfile`）。如需更多，修改 Dockerfile 后 `docker compose build oj-judge && docker compose up -d oj-judge`，并在系统设置中启用对应语言。

**Q: 如何导入/创建题目？**
A: Web 管理端「题库 → 新建题目 → 编辑 → 上传测试数据（zip 或逐个文件）+ 配置 checker/spj」，详见 Hydro 官方文档。

## 相关链接

- Hydro 项目：https://github.com/hydro-dev/Hydro
- Hydro 官方文档：https://hydro.js.org/docs/
- 接口复用：见 [API.md](./API.md)