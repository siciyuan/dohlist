import { NextResponse } from "next/server"
import { buildQuery, parseResponse, TYPE_BY_NAME, type DnsRecord } from "@/lib/dns-wire"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type TestRequest = {
  url: string
  domain?: string
  type?: string
}

export type TestResponse = {
  ok: boolean
  status?: number
  latencyMs?: number
  rcode?: string
  answers?: DnsRecord[]
  error?: string
}

export async function POST(request: Request) {
  let body: TestRequest
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: "无效的请求体" }, { status: 400 })
  }

  const { url } = body
  const domain = (body.domain || "example.com").trim()
  const type = TYPE_BY_NAME[(body.type || "A").toUpperCase()] ?? 1

  if (!url || !/^https:\/\//.test(url)) {
    return NextResponse.json({ ok: false, error: "必须是 https:// 开头的 DoH URL" }, { status: 400 })
  }

  const query = buildQuery(domain, type)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  const start = performance.now()

  // base64url 编码（用于 GET 回退）
  const b64url = Buffer.from(query).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

  async function doPost() {
    return fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/dns-message",
        accept: "application/dns-message",
      },
      body: Buffer.from(query),
      signal: controller.signal,
      cache: "no-store",
    })
  }

  async function doGet() {
    const sep = url.includes("?") ? "&" : "?"
    return fetch(`${url}${sep}dns=${b64url}`, {
      method: "GET",
      headers: { accept: "application/dns-message" },
      signal: controller.signal,
      cache: "no-store",
    })
  }

  try {
    let res = await doPost()
    // 某些端点对 POST 返回 405/505 等，回退到 GET
    if (!res.ok && [405, 415, 501, 505].includes(res.status)) {
      res = await doGet()
    }
    const buf = await res.arrayBuffer()
    const latencyMs = Math.round(performance.now() - start)
    clearTimeout(timeout)

    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        status: res.status,
        latencyMs,
        error: `HTTP ${res.status}`,
      } satisfies TestResponse)
    }

    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/dns-message") || buf.byteLength < 12) {
      return NextResponse.json({
        ok: false,
        status: res.status,
        latencyMs,
        error: "响应不是有效的 DNS 报文",
      } satisfies TestResponse)
    }

    const parsed = parseResponse(buf)
    return NextResponse.json({
      ok: parsed.rcode === 0,
      status: res.status,
      latencyMs,
      rcode: parsed.rcodeText,
      answers: parsed.answers,
    } satisfies TestResponse)
  } catch (err) {
    clearTimeout(timeout)
    const latencyMs = Math.round(performance.now() - start)
    const isAbort = err instanceof Error && err.name === "AbortError"
    return NextResponse.json({
      ok: false,
      latencyMs,
      error: isAbort ? "超时 (>8s)" : err instanceof Error ? err.message : "连接失败",
    } satisfies TestResponse)
  }
}
