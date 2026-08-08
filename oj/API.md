# Hydro OJ 接口文档（供后续开发复用）

> 本文档所有端点均已在本机部署实例（v5.0.4）上实测验证。
> 基址 `BASE = http://localhost:8088`（容器内端口 8888）。
> 默认域 `system`，URL 中可省略（`/p/1` 等价 `/d/system/p/1`）。

## 1. 认证

Hydro 采用**会话令牌（sid）**鉴权，登录后拿到 `sid`，之后两种携带方式任选：
- Cookie：`Cookie: sid=<sid>`
- 请求头：`Authorization: Bearer <sid>`

### 1.1 登录

```
POST /login
Content-Type: application/x-www-form-urlencoded

uname=admin&password=<密码>&rememberme=true
```

- 成功：`200`，`Set-Cookie: sid=...; sid.sig=...`（后续请求带上 Cookie 即可）。
- 失败：对应 HydroError（如 `UserNotFoundError` / 密码错误）。

### 1.2 注册（默认开放）

```
POST /register
uname=xxx&password=xxx&mail=xxx@example.com
```

### 1.3 登出

```
POST /logout
```

## 2. 核心端点

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| GET | `/` | 首页 | 否 |
| GET | `/p` | 题库列表（HTML） | 否 |
| GET | `/p/{pid}` | 题目详情（pid 为数字，如 `/p/1`） | 否 |
| GET | `/p/{pid}/submit` | 提交页（HTML 内含该题允许的语言） | 是 |
| POST | `/p/{pid}/submit` | 提交代码，返回 `{ rid }` | 是 |
| GET | `/record/{rid}` | 提交记录详情（HTML，内含结果） | 视题目权限 |
| GET | `/status` | 服务状态页 | 否 |
| GET | `/user/{uid}` | 用户主页（HTML） | 否 |
| GET | `/rank` | 排行榜（HTML） | 否 |
| WS | `/record-detail-conn?domainId=system&rid={rid}` | 评测结果实时推送 | 同 record |

### 2.1 提交代码（重点）

```
POST /p/{pid}/submit
Content-Type: application/x-www-form-urlencoded

lang=py.py3&code=a%2Cb%3Dmap(int%2Cinput().split())%3Bprint(a%2Bb)
```

参数：
- `lang`：语言 key（见第 3 节，必填）
- `code`：源代码（必填；也可用 multipart 文件字段 `file` 上传）
- `pretest` / `input[]`：自测（可选）
- `tid`：比赛/作业提交时指定（可选）

响应：成功返回 `{"rid": "<24位ObjectId>"}`（或重定向到 `/record/{rid}`）。
实测：提交 Python a+b 到 `system/1`，评测机判出 `status:1, score:100`。

### 2.2 获取评测结果

- 简单方式：轮询 `GET /record/{rid}`，从页面 JSON（`window.RecordContext`）或直接查询数据库取 `status/score`。
- 实时方式：WebSocket `/record-detail-conn?domainId=system&rid={rid}` 接收状态推送（前端即用此方式）。
- 直接查库（内部）：`docker exec oj-mongo mongosh hydro --quiet --eval "db.record.findOne({_id:ObjectId('{rid}')})"`，字段：`status, score, time(ms), memory(KB), lang, pid`。

### 2.3 评测状态码（来自 Hydro 源码 `@hydrooj/common/status.ts`）

| 值 | 含义 | 缩写 |
|----|------|------|
| 0 | Waiting 排队中 | — |
| 1 | Accepted 通过 | AC |
| 2 | Wrong Answer 答案错误 | WA |
| 3 | Time Limit Exceeded 超时 | TLE |
| 4 | Memory Limit Exceeded 超内存 | MLE |
| 5 | Output Limit Exceeded 超输出 | OLE |
| 6 | Runtime Error 运行错误 | RE |
| 7 | Compile Error 编译错误 | CE |
| 8 | System Error 系统错误 | SE |
| 9 | Cancelled 已取消 | — |
| 20 | Judging 评测中 | — |
| 21 | Compiling 编译中 | — |
| 22 | Fetched 已拉取 | — |
| 30 | Ignored 忽略 | IGN |
| 31 | Format Error 格式错误 | FE |

## 3. 语言 key（已从提交页实测）

| key | 语言 |
|-----|------|
| `bash` | Bash |
| `c` | C |
| `cc` | C++（默认） |
| `cc.cc98` / `cc.cc98o2` | C++98 / C++98(O2) |
| `cc.cc11` / `cc.cc11o2` | C++11 / C++11(O2) |
| `cc.cc14` / `cc.cc14o2` | C++14 / C++14(O2) |
| `cc.cc17` / `cc.cc17o2` | C++17 / C++17(O2) |
| `cc.cc20` / `cc.cc20o2` | C++20 / C++20(O2) |
| `pas` | Pascal |
| `java` | Java |
| `kt` / `kt.jvm` | Kotlin / Kotlin(JVM) |
| `py.py2` | Python 2 |
| `py.py3` | Python 3 |
| `py.pypy3` | PyPy3 |
| `php` | PHP |
| `rs` | Rust |
| `hs` | Haskell |
| `js` | Node.js |
| `go` | Golang |
| `rb` | Ruby |
| `cs` | C# |
| `r` | R |

## 4. 调用示例

### PowerShell

```powershell
$base = 'http://localhost:8088'
$ws = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$pass = (Get-Content oj\.admin_password -Raw).Trim()

# 登录（拿 sid cookie）
Invoke-WebRequest -Uri "$base/login" -Method Post `
  -Body @{ uname='admin'; password=$pass; rememberme='true' } -WebSession $ws | Out-Null

# 提交
$r = Invoke-RestMethod -Uri "$base/p/1/submit" -Method Post `
  -Body @{ lang='py.py3'; code="a,b=map(int,input().split());print(a+b)" } -WebSession $ws
Write-Output "rid: $($r.rid)"
```

### Python（requests）

```python
import requests

BASE = "http://localhost:8088"
s = requests.Session()
s.post(f"{BASE}/login", data={"uname": "admin", "password": "...", "rememberme": "true"})

r = s.post(f"{BASE}/p/1/submit", data={"lang": "py.py3", "code": "a,b=map(int,input().split());print(a+b)"})
rid = r.json().get("rid") or r.url.rstrip("/").rsplit("/", 1)[-1]
print(rid)
```

### curl

```bash
curl -s -c oj_cookies.txt -d 'uname=admin&password=...&rememberme=true' http://localhost:8088/login
curl -s -b oj_cookies.txt -d 'lang=py.py3&code=print(1)' http://localhost:8088/p/1/submit
```

## 5. 题目管理（复用建议）

- **Web 管理端**（推荐）：登录 admin →「题库 → 新建题目」，编辑题面、上传测试数据（`1.in/1.out`… 或 zip）、配置 checker。
- **CLI**：`docker exec oj-backend hydrooj cli ...`（调用后端 model 函数，如 `user create/setSuperAdmin`）。
- **批量导入**：Hydro 支持从 zip 批量导入题目（管理端「导入」功能）。
- 题目数据存储：`oj/data/file`（`/data/file`），测试数据以 `data/` 字段记录在 `document` 集合。

## 6. 后续接入现有项目（算法可视化演示）的建议

现有后端 `backend/app/judge/` 已有一套自研评测服务（FastAPI `/api/judge`，MVP 仅支持 C++）。
两套可长期并存，按场景取舍：

| 场景 | 建议 |
|------|------|
| 页内即时小练习、快速自测 | 继续用自研 `local_judge` / `docker_judge`（毫秒级） |
| 完整题库 + 多语言判题 + 账号/排行/比赛 | 接入本 OJ：用 `requests` 封装 `HydroClient`（login / submit / result / problem 列表） |
| 希望 OJ 数据进入现有 FastAPI | 在 `backend` 加 `HYDRO_BASE_URL` 配置 + 转发路由，或定时同步 `record`/`problem` 到自有库 |

推荐封装（Python）：

```python
class HydroClient:
    def __init__(self, base: str, uname: str, password: str):
        self.s = requests.Session()
        self.base = base
        self.s.post(f"{base}/login", data={"uname": uname, "password": password})

    def submit(self, pid: int, lang: str, code: str) -> str:
        r = self.s.post(f"{self.base}/p/{pid}/submit", data={"lang": lang, "code": code})
        return r.json().get("rid")

    def result(self, rid: str):
        # 轮询或 WebSocket；此处给最小轮询示例
        import time
        for _ in range(120):
            r = self.s.get(f"{self.base}/record/{rid}")
            # 解析页面内 JSON / 或直接查库
            time.sleep(0.5)
```

> 注意：Hydro 的 `/record/{rid}` 返回 HTML（服务端渲染含结果），如需纯 JSON，可扩展为
> 在现有 FastAPI 后端加一层 `/oj/record/{rid}` 代理，用 `BeautifulSoup` 或 WebSocket 提取字段，
> 或直接读 MongoDB（`record` 集合）——本部署的 mongo 与后端同机，可通过 `pymongo` 直连 `localhost:27017`（内部网络）。