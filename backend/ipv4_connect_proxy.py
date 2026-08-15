"""IPv4-only CONNECT 代理：强制 opencode serve 的 HTTPS 出站走 IPv4。

背景：本机网络到 Cloudflare IPv6 段（2606:4700:78::...，opencode.ai 的 AAAA）丢包
高达 66%，TLS 层几乎必然挂起；而 IPv4（172.65.90.20-23）连通（curl 2-4s 返回）。
Bun 运行时（opencode）的 fetch 尊重 HTTPS_PROXY 环境变量，所以给 serve 配一个
本地 CONNECT 代理，代理把目标域名强制解析为 IPv4 再建连，即可绕过 IPv6 挂死。

- 监听 127.0.0.1:24444
- 收到 CONNECT host:443 后，用 getaddrinfo(AF_INET) 解析出 IPv4 地址连接
- 隧道建立后双向 pipe（TLS 端到端，SNI/证书校验不受影响）

配套：
- backend/app/agent.py 的 _spawn() 会设 env["HTTPS_PROXY"]="http://127.0.0.1:24444"
  并清掉宿主注入的 ANTHROPIC_* 变量（否则 anthropic provider 会被
  ANTHROPIC_BASE_URL 劫持到别的本地代理）。
- 开机自启：启动文件夹 start_algorithm_site.vbs 同款机制（见 docs/固定域名部署说明.md）。
"""
import socket
import threading

LISTEN_HOST = "127.0.0.1"
LISTEN_PORT = 24444


def resolve_ipv4(host: str, port: int) -> str:
    """把域名强制解析为 IPv4 地址（返回第一个 A 记录）。"""
    infos = socket.getaddrinfo(host, port, socket.AF_INET, socket.SOCK_STREAM)
    return infos[0][4][0]


def _pipe(src: socket.socket, dst: socket.socket) -> None:
    try:
        while True:
            data = src.recv(65536)
            if not data:
                break
            dst.sendall(data)
    except Exception:
        pass
    finally:
        try:
            dst.shutdown(socket.SHUT_WR)
        except Exception:
            pass


def _handle(client: socket.socket, _addr) -> None:
    try:
        client.settimeout(15)
        head = b""
        while b"\r\n\r\n" not in head:
            chunk = client.recv(4096)
            if not chunk:
                break
            head += chunk
        first = head.split(b"\r\n", 1)[0].decode("ascii", "ignore")
        if not first.upper().startswith("CONNECT "):
            client.sendall(b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\n\r\n")
            return
        target = first.split()[1]
        host, _, port_s = target.partition(":")
        port = int(port_s or 443)
        ip = resolve_ipv4(host, port)
        upstream = socket.create_connection((ip, port), timeout=15)
        client.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
        client.settimeout(None)
        upstream.settimeout(None)
        t1 = threading.Thread(target=_pipe, args=(client, upstream), daemon=True)
        t2 = threading.Thread(target=_pipe, args=(upstream, client), daemon=True)
        t1.start()
        t2.start()
        t1.join()
        t2.join()
        upstream.close()
    except Exception:
        pass
    finally:
        try:
            client.close()
        except Exception:
            pass


def main() -> None:
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((LISTEN_HOST, LISTEN_PORT))
    server.listen(128)
    print(f"IPv4-only CONNECT proxy listening on {LISTEN_HOST}:{LISTEN_PORT}", flush=True)
    while True:
        conn, addr = server.accept()
        threading.Thread(target=_handle, args=(conn, addr), daemon=True).start()


if __name__ == "__main__":
    main()
