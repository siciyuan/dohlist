"use client"

import { useMemo, useState } from "react"
import type { DohServer } from "@/lib/doh-servers"
import type { TestResponse } from "@/app/api/test/route"
import { DohServerCard, type TestState } from "@/components/doh-server-card"
import { Button } from "@/components/ui/button"
import { Play, Search, Loader2, ArrowDownUp } from "lucide-react"

type SortMode = "default" | "latency"

const DOMAINS = ["example.com", "cloudflare.com", "github.com", "wikipedia.org"]
const RECORD_TYPES = ["A", "AAAA", "TXT"]

export function ServerExplorer({ servers }: { servers: DohServer[] }) {
  const [results, setResults] = useState<Record<string, TestState>>({})
  const [query, setQuery] = useState("")
  const [domain, setDomain] = useState(DOMAINS[0])
  const [recordType, setRecordType] = useState("A")
  const [sort, setSort] = useState<SortMode>("default")
  const [testingAll, setTestingAll] = useState(false)

  async function runTest(server: DohServer) {
    setResults((prev) => ({ ...prev, [server.id]: { status: "testing" } }))
    try {
      const res = await fetch("/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: server.url, domain, type: recordType }),
      })
      const data: TestResponse = await res.json()
      setResults((prev) => ({
        ...prev,
        [server.id]: {
          status: data.ok ? "success" : "error",
          result: data,
        },
      }))
    } catch (err) {
      setResults((prev) => ({
        ...prev,
        [server.id]: {
          status: "error",
          result: { ok: false, error: err instanceof Error ? err.message : "请求失败" },
        },
      }))
    }
  }

  async function testAll() {
    setTestingAll(true)
    // 并发测试，限制批量以免过载
    const list = filtered
    const concurrency = 4
    for (let i = 0; i < list.length; i += concurrency) {
      await Promise.all(list.slice(i, i + concurrency).map((s) => runTest(s)))
    }
    setTestingAll(false)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = servers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.provider.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q) ||
        s.features.some((f) => f.toLowerCase().includes(q)),
    )
    if (sort === "latency") {
      list = [...list].sort((a, b) => {
        const la = results[a.id]?.result?.latencyMs
        const lb = results[b.id]?.result?.latencyMs
        const okA = results[a.id]?.status === "success"
        const okB = results[b.id]?.status === "success"
        if (okA && !okB) return -1
        if (!okA && okB) return 1
        if (la == null && lb == null) return 0
        if (la == null) return 1
        if (lb == null) return -1
        return la - lb
      })
    }
    return list
  }, [servers, query, sort, results])

  const tested = Object.values(results).filter((r) => r.status !== "testing")
  const successCount = tested.filter((r) => r.status === "success").length

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-24">
      {/* 控制栏 */}
      <div className="sticky top-0 z-10 -mx-4 mb-6 border-b border-border bg-background/85 px-4 py-4 backdrop-blur">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索名称、提供商、特性…"
                className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="搜索 DoH 服务器"
              />
            </div>
            <Button onClick={testAll} disabled={testingAll} className="gap-2">
              {testingAll ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
              {testingAll ? "测试中…" : "测试全部"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="flex items-center gap-2 text-muted-foreground">
              域名
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="h-8 rounded-md border border-input bg-card px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-muted-foreground">
              类型
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
                className="h-8 rounded-md border border-input bg-card px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => setSort((s) => (s === "latency" ? "default" : "latency"))}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                sort === "latency"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowDownUp className="size-3.5" />
              按延迟排序
            </button>
            {tested.length > 0 && (
              <span className="ml-auto text-xs text-muted-foreground">
                已测 {tested.length} · 成功{" "}
                <span className="font-medium text-primary">{successCount}</span> · 失败{" "}
                <span className="font-medium text-destructive">{tested.length - successCount}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 列表 */}
      <div className="grid gap-3">
        {filtered.map((server) => (
          <DohServerCard
            key={server.id}
            server={server}
            state={results[server.id]}
            onTest={() => runTest(server)}
          />
        ))}
        {filtered.length === 0 && (
          <p className="py-16 text-center text-sm text-muted-foreground">没有匹配的服务器</p>
        )}
      </div>
    </section>
  )
}
