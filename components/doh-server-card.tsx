"use client"

import { useState } from "react"
import type { DohServer } from "@/lib/doh-servers"
import type { TestResponse } from "@/app/api/test/route"
import { Button } from "@/components/ui/button"
import {
  Loader2,
  Play,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  ChevronDown,
  Zap,
  Server,
  MapPin,
} from "lucide-react"

export type TestState = {
  status: "testing" | "success" | "error"
  result?: TestResponse
}

function latencyColor(ms: number) {
  if (ms < 150) return "text-primary"
  if (ms < 400) return "text-amber-500 dark:text-amber-400"
  return "text-orange-500 dark:text-orange-400"
}

export function DohServerCard({
  server,
  state,
  onTest,
}: {
  server: DohServer
  state?: TestState
  onTest: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const testing = state?.status === "testing"
  const result = state?.result

  async function copyUrl() {
    const text = server.url
    let ok = false

    // 优先使用 Clipboard API（需要安全上下文）
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch {
      ok = false
    }

    // 降级方案：适用于 iframe / 非安全上下文（如 v0 预览）
    if (!ok) {
      try {
        const ta = document.createElement("textarea")
        ta.value = text
        ta.setAttribute("readonly", "")
        ta.style.position = "fixed"
        ta.style.top = "-9999px"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        ta.setSelectionRange(0, text.length)
        ok = document.execCommand("copy")
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }

    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  const answers = result?.answers ?? []

  return (
    <div className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-card-foreground">{server.name}</h3>
            {state?.status === "success" && (
              <CheckCircle2 className="size-4 text-primary" aria-label="可用" />
            )}
            {state?.status === "error" && (
              <XCircle className="size-4 text-destructive" aria-label="不可用" />
            )}
          </div>

          <button
            onClick={copyUrl}
            className="group mt-1.5 flex max-w-full items-center gap-1.5 text-left"
            title="点击复制"
          >
            <code className="truncate font-mono text-xs text-muted-foreground group-hover:text-foreground">
              {server.url}
            </code>
            {copied ? (
              <Check className="size-3.5 shrink-0 text-primary" />
            ) : (
              <Copy className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            )}
          </button>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Server className="size-3" />
              {server.provider}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="size-3" />
              {server.location}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {server.features.map((f) => (
              <span
                key={f}
                className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground"
              >
                {f}
              </span>
            ))}
            {server.logging === "no-log" && (
              <span className="rounded-full border border-primary/40 px-2 py-0.5 text-[11px] font-medium text-primary">
                无日志
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 sm:flex-col sm:items-end">
          <div className="flex items-center gap-2">
            {testing ? (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                测试中
              </span>
            ) : result?.latencyMs != null && state?.status === "success" ? (
              <span className={`flex items-center gap-1 text-lg font-semibold tabular-nums ${latencyColor(result.latencyMs)}`}>
                <Zap className="size-4" />
                {result.latencyMs}
                <span className="text-xs font-normal text-muted-foreground">ms</span>
              </span>
            ) : state?.status === "error" ? (
              <span className="text-sm font-medium text-destructive">{result?.error ?? "失败"}</span>
            ) : null}
          </div>
          <Button
            size="sm"
            variant={state?.status === "success" ? "outline" : "default"}
            onClick={onTest}
            disabled={testing}
            className="gap-1.5"
          >
            <Play className="size-3.5" />
            测试
          </Button>
        </div>
      </div>

      {/* 结果详情 */}
      {state?.status === "success" && (
        <div className="mt-3 border-t border-border pt-3">
          <button
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
            解析结果 · {result?.rcode} · {answers.length} 条记录
          </button>
          {expanded && (
            <div className="mt-2 space-y-1">
              {answers.length === 0 && (
                <p className="text-xs text-muted-foreground">无应答记录（该类型可能不存在）</p>
              )}
              {answers.map((a, i) => (
                <div
                  key={i}
                  className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs"
                >
                  <span className="rounded bg-primary/15 px-1.5 py-0.5 font-semibold text-primary">
                    {a.type}
                  </span>
                  <span className="break-all text-foreground">{a.data}</span>
                  <span className="ml-auto text-muted-foreground">TTL {a.ttl}s</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
