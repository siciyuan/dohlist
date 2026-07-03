import { dohServers } from "@/lib/doh-servers"
import { ServerExplorer } from "@/components/server-explorer"
import { ShieldCheck, Globe } from "lucide-react"

export default function Page() {
  return (
    <main className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-14">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="size-5" />
            <span className="text-sm font-medium uppercase tracking-wider">DNS over HTTPS</span>
          </div>
          <h1 className="mt-3 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            DoH 服务器合集与测速工具
          </h1>
          <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-muted-foreground">
            精选的公共 DNS over HTTPS 服务器目录。内置基于 RFC 8484 的实时测试程序，可直接向每个端点发送真实
            DNS 查询，测量延迟并查看解析结果，帮助你挑选最快、最可靠的加密 DNS。
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Globe className="size-3.5 text-primary" />共 {dohServers.length} 个服务器
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-primary" />
              服务端代理测试，无 CORS 限制
            </span>
          </div>
        </div>
      </header>

      <ServerExplorer servers={dohServers} />

      <footer className="border-t border-border">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 text-xs leading-relaxed text-muted-foreground">
          <p>
            测试通过服务端向 DoH 端点发送 <code className="font-mono">application/dns-message</code>{" "}
            查询完成，延迟为服务器到该端点的往返耗时，仅供参考，实际客户端表现取决于你的网络环境。
          </p>
        </div>
      </footer>
    </main>
  )
}
