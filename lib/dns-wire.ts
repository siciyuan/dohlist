/**
 * 最小化的 DNS 报文编码/解码工具（RFC 1035 / RFC 8484）。
 * 用于在服务端构造 application/dns-message 查询并解析响应。
 */

export const DNS_TYPES: Record<number, string> = {
  1: "A",
  2: "NS",
  5: "CNAME",
  6: "SOA",
  12: "PTR",
  15: "MX",
  16: "TXT",
  28: "AAAA",
  33: "SRV",
  257: "CAA",
}

export const TYPE_BY_NAME: Record<string, number> = {
  A: 1,
  AAAA: 28,
  CNAME: 5,
  MX: 15,
  TXT: 16,
  NS: 2,
}

/** 构造一个标准 DNS 查询报文 */
export function buildQuery(domain: string, type = 1): Uint8Array {
  const header = new Uint8Array(12)
  // ID = 0（DoH 推荐），Flags = 0x0100（RD=1，标准递归查询）
  header[2] = 0x01
  // QDCOUNT = 1
  header[5] = 0x01

  const labels = domain.replace(/\.$/, "").split(".")
  const qnameParts: number[] = []
  for (const label of labels) {
    const bytes = new TextEncoder().encode(label)
    qnameParts.push(bytes.length)
    qnameParts.push(...bytes)
  }
  qnameParts.push(0) // 根标签结束

  const question = new Uint8Array(qnameParts.length + 4)
  question.set(qnameParts, 0)
  const dv = new DataView(question.buffer)
  dv.setUint16(qnameParts.length, type) // QTYPE
  dv.setUint16(qnameParts.length + 2, 1) // QCLASS = IN

  const out = new Uint8Array(header.length + question.length)
  out.set(header, 0)
  out.set(question, header.length)
  return out
}

export type DnsRecord = {
  name: string
  type: string
  ttl: number
  data: string
}

export type DnsResult = {
  rcode: number
  rcodeText: string
  answers: DnsRecord[]
}

const RCODE_TEXT: Record<number, string> = {
  0: "NOERROR",
  1: "FORMERR",
  2: "SERVFAIL",
  3: "NXDOMAIN",
  4: "NOTIMP",
  5: "REFUSED",
}

/** 读取（可能被压缩的）域名 */
function readName(view: DataView, offset: number): { name: string; next: number } {
  const labels: string[] = []
  let jumped = false
  let next = offset
  let pos = offset
  let guard = 0

  while (guard++ < 128) {
    const len = view.getUint8(pos)
    if (len === 0) {
      pos += 1
      if (!jumped) next = pos
      break
    }
    if ((len & 0xc0) === 0xc0) {
      // 压缩指针
      const pointer = ((len & 0x3f) << 8) | view.getUint8(pos + 1)
      if (!jumped) next = pos + 2
      jumped = true
      pos = pointer
      continue
    }
    pos += 1
    let label = ""
    for (let i = 0; i < len; i++) {
      label += String.fromCharCode(view.getUint8(pos + i))
    }
    labels.push(label)
    pos += len
  }

  return { name: labels.join("."), next }
}

function readRdata(view: DataView, type: number, rdlength: number, offset: number): string {
  if (type === 1 && rdlength === 4) {
    // A
    return `${view.getUint8(offset)}.${view.getUint8(offset + 1)}.${view.getUint8(offset + 2)}.${view.getUint8(offset + 3)}`
  }
  if (type === 28 && rdlength === 16) {
    // AAAA
    const parts: string[] = []
    for (let i = 0; i < 16; i += 2) {
      parts.push(view.getUint16(offset + i).toString(16))
    }
    return parts.join(":").replace(/(^|:)0(:0)+(:|$)/, "::").replace(/:{3,}/, "::")
  }
  if (type === 5 || type === 2 || type === 12) {
    // CNAME / NS / PTR
    return readName(view, offset).name
  }
  if (type === 16) {
    // TXT
    let out = ""
    let pos = offset
    const end = offset + rdlength
    while (pos < end) {
      const len = view.getUint8(pos)
      pos += 1
      for (let i = 0; i < len; i++) out += String.fromCharCode(view.getUint8(pos + i))
      pos += len
    }
    return out
  }
  return `(${rdlength} bytes)`
}

/** 解析 DNS 响应报文 */
export function parseResponse(buffer: ArrayBuffer): DnsResult {
  const view = new DataView(buffer)
  const flags = view.getUint16(2)
  const rcode = flags & 0x0f
  const qdcount = view.getUint16(4)
  const ancount = view.getUint16(6)

  let offset = 12
  // 跳过问题区
  for (let i = 0; i < qdcount; i++) {
    const { next } = readName(view, offset)
    offset = next + 4 // QTYPE + QCLASS
  }

  const answers: DnsRecord[] = []
  for (let i = 0; i < ancount; i++) {
    const { name, next } = readName(view, offset)
    offset = next
    const type = view.getUint16(offset)
    offset += 2
    offset += 2 // class
    const ttl = view.getUint32(offset)
    offset += 4
    const rdlength = view.getUint16(offset)
    offset += 2
    const data = readRdata(view, type, rdlength, offset)
    offset += rdlength
    answers.push({
      name,
      type: DNS_TYPES[type] ?? String(type),
      ttl,
      data,
    })
  }

  return {
    rcode,
    rcodeText: RCODE_TEXT[rcode] ?? `RCODE ${rcode}`,
    answers,
  }
}
