export const CANVAS_AI_PROTOCOLS = [
  "siyuan",
  "openai",
  "openai-responses",
  "anthropic-messages",
  "gemini-interactions",
] as const

export type CanvasAiProtocol = typeof CANVAS_AI_PROTOCOLS[number]
export type CanvasAiWireProtocol = Exclude<CanvasAiProtocol, "siyuan">

export const SIYUAN_AI_FOLLOW_EDITOR = "follow-editor"
export const SIYUAN_AI_FOLLOW_AGENT = "follow-agent"

export interface CanvasAiConfigInput {
  protocol?: string
  provider?: string
  siyuanProvider?: string
  baseUrl?: string
  apiKey?: string
  model?: string
  requestTimeoutSeconds?: number
  temperature?: number
  maxTokens?: number
  headers?: Record<string, string>
}

export interface CanvasAiResolvedConfig {
  protocol: CanvasAiWireProtocol
  provider: string
  baseUrl: string
  apiKey: string
  model: string
  requestTimeoutSeconds: number
  temperature: number
  maxTokens: number
  headers?: Record<string, string>
}

export interface CanvasAiSettingsLike {
  aiProtocol?: string
  aiSiyuanProvider?: string
  aiProvider?: string
  aiBaseUrl?: string
  aiApiKey?: string
  aiModel?: string
  aiRequestTimeoutSeconds?: number
  aiTemperature?: number
  aiMaxTokens?: number
}

interface SiyuanAiModel {
  id?: string
  name?: string
  enabled?: boolean
}

interface SiyuanAiProvider {
  id?: string
  name?: string
  displayName?: string
  enabled?: boolean
  baseURL?: string
  apiKey?: string
  protocol?: string
  models?: SiyuanAiModel[]
}

interface SiyuanAiConfig {
  providers?: SiyuanAiProvider[]
  editing?: { modelId?: string }
  agent?: { modelId?: string }
}

export interface CanvasAiCompletionRequest {
  system: string
  user: string
  temperature?: number
  maxTokens?: number
  json?: boolean
  signal?: AbortSignal
}

export function isCanvasAiProtocol(value: unknown): value is CanvasAiProtocol {
  return typeof value === "string" && (CANVAS_AI_PROTOCOLS as readonly string[]).includes(value)
}

export function canvasAiConfigFromSettings(settings: CanvasAiSettingsLike): CanvasAiConfigInput {
  return {
    protocol: settings.aiProtocol,
    siyuanProvider: settings.aiSiyuanProvider,
    provider: settings.aiProvider,
    baseUrl: settings.aiBaseUrl,
    apiKey: settings.aiApiKey,
    model: settings.aiModel,
    requestTimeoutSeconds: settings.aiRequestTimeoutSeconds,
    temperature: settings.aiTemperature,
    maxTokens: settings.aiMaxTokens,
  }
}

function getSiyuanAiConfig(): SiyuanAiConfig | undefined {
  if (typeof window === "undefined") return undefined
  return (window as any)?.siyuan?.config?.ai as SiyuanAiConfig | undefined
}

export function getSiyuanAiProviders(): SiyuanAiProvider[] {
  const providers = getSiyuanAiConfig()?.providers
  return Array.isArray(providers) ? providers : []
}

export function getSiyuanAiProviderLabel(provider: SiyuanAiProvider): string {
  return (provider.displayName || provider.name || provider.id || "").trim() || "未命名供应商"
}

export function getSiyuanAiProviderModelNames(provider: SiyuanAiProvider): string[] {
  const models = Array.isArray(provider.models) ? provider.models : []
  const enabledNames: string[] = []
  const disabledNames: string[] = []
  for (const model of models) {
    const name = (model?.name || model?.id || "").trim()
    if (!name) continue
    const target = model.enabled === false ? disabledNames : enabledNames
    if (!target.includes(name)) target.push(name)
  }
  return [...enabledNames, ...disabledNames]
}

function getProviderDefaultModelName(provider: SiyuanAiProvider): string {
  const models = Array.isArray(provider.models) ? provider.models : []
  const enabled = models.find(model => model.enabled !== false) || models[0]
  return (enabled?.name || enabled?.id || "").trim()
}

function findEnabledModelById(modelId: string): { provider: SiyuanAiProvider; model: string } | null {
  const target = modelId.trim()
  if (!target) return null
  for (const provider of getSiyuanAiProviders()) {
    if (provider.enabled === false) continue
    for (const model of provider.models || []) {
      if (model.enabled === false) continue
      const name = (model.name || "").trim()
      const id = (model.id || "").trim()
      if (name === target || id === target) {
        return { provider, model: name || id }
      }
    }
  }
  return null
}

function getSiYuanProviderSelection(input: CanvasAiConfigInput, options: { requireModel: boolean }): { provider: SiyuanAiProvider; model: string } {
  const selection = (input.siyuanProvider || "").trim()
  if (selection === SIYUAN_AI_FOLLOW_EDITOR || selection === SIYUAN_AI_FOLLOW_AGENT) {
    const config = getSiyuanAiConfig()
    const isEditor = selection === SIYUAN_AI_FOLLOW_EDITOR
    const modelId = (isEditor ? config?.editing?.modelId : config?.agent?.modelId) || ""
    if (!modelId.trim()) {
      throw new Error(isEditor
        ? "思源尚未设置编辑器默认模型，请先在思源 AI 设置中配置"
        : "思源尚未设置智能体默认模型，请先在思源 AI 设置中配置")
    }
    const matched = findEnabledModelById(modelId)
    if (!matched) {
      throw new Error(isEditor
        ? "未找到编辑器默认模型对应的思源 AI 供应商，请检查思源 AI 设置"
        : "未找到智能体默认模型对应的思源 AI 供应商，请检查思源 AI 设置")
    }
    return matched
  }

  if (!selection) {
    throw new Error("请选择思源 AI 供应商")
  }
  const provider = getSiyuanAiProviders().find(item => item.id === selection)
  if (!provider) {
    throw new Error(`未找到思源 AI 供应商「${selection}」，请检查思源 AI 设置或重新选择`)
  }
  const configuredModel = (input.model || "").trim()
  const model = configuredModel || (options.requireModel ? getProviderDefaultModelName(provider) : "")
  if (options.requireModel && !model) {
    throw new Error(`请填写模型名称，或为思源 AI 供应商「${getSiyuanAiProviderLabel(provider)}」启用模型`)
  }
  return { provider, model }
}

function buildSiyuanResolvedConfig(
  input: CanvasAiConfigInput,
  selection: { provider: SiyuanAiProvider; model: string },
): CanvasAiResolvedConfig {
  const { provider, model } = selection
  const label = getSiyuanAiProviderLabel(provider)
  const rawProtocol = (provider.protocol || "openai").trim()
  if (!isCanvasAiProtocol(rawProtocol) || rawProtocol === "siyuan") {
    throw new Error(`思源 AI 供应商「${label}」使用的协议「${rawProtocol}」暂不支持`)
  }
  const baseUrl = (provider.baseURL || "").trim().replace(/\/+$/, "")
  if (!baseUrl) {
    throw new Error(`思源 AI 供应商「${label}」未配置 Base URL`)
  }
  return {
    protocol: rawProtocol,
    provider: provider.id || label,
    baseUrl,
    apiKey: provider.apiKey || "",
    model,
    requestTimeoutSeconds: input.requestTimeoutSeconds ?? 30,
    temperature: input.temperature ?? 0.7,
    maxTokens: input.maxTokens ?? 4096,
    headers: input.headers,
  }
}

function resolveWireConfig(input: CanvasAiConfigInput, protocol: CanvasAiWireProtocol, options: { requireModel: boolean }): CanvasAiResolvedConfig {
  const baseUrl = (input.baseUrl || "").trim().replace(/\/+$/, "")
  if (!baseUrl) {
    throw new Error("请填写 API 接口地址")
  }
  const model = (input.model || "").trim()
  if (options.requireModel && !model) {
    throw new Error("请填写模型名称")
  }
  return {
    protocol,
    provider: (input.provider || "").trim() || protocol,
    baseUrl,
    apiKey: (input.apiKey || "").trim(),
    model,
    requestTimeoutSeconds: input.requestTimeoutSeconds ?? 30,
    temperature: input.temperature ?? 0.7,
    maxTokens: input.maxTokens ?? 4096,
    headers: input.headers,
  }
}

function normalizeInputProtocol(input: CanvasAiConfigInput): CanvasAiProtocol {
  const rawProtocol = (input.protocol || "").trim()
  if (!rawProtocol) {
    // 兼容未携带协议的历史配置：带接口地址或密钥的按 Chat Completions 处理，否则走思源供应商
    const looksCustom = Boolean((input.baseUrl || "").trim() || (input.apiKey || "").trim() || (input.model || "").trim())
    return looksCustom ? "openai" : "siyuan"
  }
  if (isCanvasAiProtocol(rawProtocol)) {
    return rawProtocol
  }
  throw new Error(`不支持的 AI 协议：${rawProtocol}`)
}

function resolveWithOptions(input: CanvasAiConfigInput, options: { requireModel: boolean }): CanvasAiResolvedConfig {
  const protocol = normalizeInputProtocol(input)
  if (protocol === "siyuan") {
    const selection = getSiYuanProviderSelection(input, options)
    return buildSiyuanResolvedConfig(input, selection)
  }
  return resolveWireConfig(input, protocol, options)
}

export function resolveCanvasAiConfig(input: CanvasAiConfigInput): CanvasAiResolvedConfig {
  return resolveWithOptions(input, { requireModel: true })
}

export function tryResolveCanvasAiConfig(input: CanvasAiConfigInput | null | undefined): CanvasAiResolvedConfig | null {
  if (!input) return null
  try {
    return resolveCanvasAiConfig(input)
  }
  catch {
    return null
  }
}

export function resolveCanvasAiEndpoint(protocol: CanvasAiWireProtocol, baseUrl: string, kind: "completion" | "models"): string {
  const base = baseUrl.trim().replace(/\/+$/, "")
  if (protocol === "openai" || protocol === "openai-responses") {
    if (kind === "models") return `${base}/models`
    return protocol === "openai" ? `${base}/chat/completions` : `${base}/responses`
  }
  if (protocol === "anthropic-messages") {
    const root = /\/v1$/i.test(base) ? base : `${base}/v1`
    return kind === "models" ? `${root}/models?limit=1000` : `${root}/messages`
  }
  const root = /\/v1(?:beta)?$/i.test(base) ? base : `${base}/v1beta`
  return kind === "models" ? `${root}/models?pageSize=1000` : `${root}/interactions`
}

function buildCanvasAiHeaders(config: CanvasAiResolvedConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  }
  if (config.protocol === "openai" || config.protocol === "openai-responses") {
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`
  }
  else if (config.protocol === "anthropic-messages") {
    headers["anthropic-version"] = "2023-06-01"
    if (config.apiKey) {
      if (/openrouter\.ai/i.test(config.baseUrl)) {
        headers.Authorization = `Bearer ${config.apiKey}`
      }
      else {
        headers["x-api-key"] = config.apiKey
      }
    }
  }
  else if (config.protocol === "gemini-interactions") {
    if (config.apiKey) headers["x-goog-api-key"] = config.apiKey
  }
  if (config.headers && typeof config.headers === "object") {
    for (const [key, value] of Object.entries(config.headers)) {
      if (key && value !== undefined && value !== null) {
        headers[key] = String(value)
      }
    }
  }
  return headers
}

function supportsAnthropicTemperature(model: string): boolean {
  const match = /claude-(?:opus|sonnet|haiku|fable|mythos)-(\d+)(?:[.-](\d)(?!\d))?/i.exec(model)
  if (!match) return true
  const major = Number(match[1])
  const minor = match[2] ? Number(match[2]) : 0
  if (major > 4) return false
  if (major === 4 && minor >= 6) return false
  return true
}

function buildCanvasAiRequestBody(config: CanvasAiResolvedConfig, request: CanvasAiCompletionRequest): Record<string, unknown> {
  const temperature = request.temperature ?? config.temperature
  const maxTokens = request.maxTokens ?? config.maxTokens
  if (config.protocol === "openai") {
    return {
      model: config.model,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
      temperature,
      max_tokens: maxTokens,
      stream: false,
      ...(request.json ? { response_format: { type: "json_object" } } : {}),
    }
  }
  if (config.protocol === "openai-responses") {
    return {
      model: config.model,
      instructions: request.system,
      input: [
        {
          role: "user",
          content: [{ type: "input_text", text: request.user }],
        },
      ],
      temperature,
      max_output_tokens: maxTokens,
      stream: false,
    }
  }
  if (config.protocol === "anthropic-messages") {
    return {
      model: config.model,
      max_tokens: maxTokens,
      system: request.system,
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: request.user }],
        },
      ],
      stream: false,
      ...(supportsAnthropicTemperature(config.model) ? { temperature } : {}),
    }
  }
  return {
    model: config.model,
    input: request.user,
    system_instruction: request.system,
    store: false,
    generation_config: {
      temperature,
      max_output_tokens: maxTokens,
    },
  }
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  return content
    .map((part: any) => {
      if (typeof part === "string") return part
      if (part && typeof part === "object") {
        if (typeof part.text === "string") return part.text
        if (typeof part.content === "string") return part.content
      }
      return ""
    })
    .join("")
}

export function extractCanvasAiResponseText(protocol: CanvasAiWireProtocol, data: any): string {
  if (!data || typeof data !== "object") return ""
  if (protocol === "openai") {
    const message = data.choices?.[0]?.message
    return extractTextFromContent(message?.content) || (typeof message?.reasoning_content === "string" ? message.reasoning_content : "")
  }
  if (protocol === "openai-responses") {
    if (typeof data.output_text === "string" && data.output_text.trim()) return data.output_text
    const parts: string[] = []
    for (const item of Array.isArray(data.output) ? data.output : []) {
      if (item?.type && item.type !== "message") continue
      for (const content of Array.isArray(item?.content) ? item.content : []) {
        if (typeof content?.text === "string" && (content.type === "output_text" || content.type === "text" || !content.type)) {
          parts.push(content.text)
        }
      }
    }
    return parts.join("")
  }
  if (protocol === "anthropic-messages") {
    const parts: string[] = []
    for (const block of Array.isArray(data.content) ? data.content : []) {
      if (block?.type === "text" && typeof block.text === "string") parts.push(block.text)
    }
    return parts.join("")
  }
  if (typeof data.output_text === "string" && data.output_text.trim()) return data.output_text
  const steps = Array.isArray(data.steps) ? data.steps : Array.isArray(data.outputs) ? data.outputs : []
  const parts: string[] = []
  for (const step of steps) {
    if (step?.type && step.type !== "model_output" && step.type !== "message") continue
    for (const content of Array.isArray(step?.content) ? step.content : []) {
      if (content?.type === "text" && typeof content.text === "string") parts.push(content.text)
    }
  }
  return parts.join("")
}

function createAbortController(timeoutSeconds: number, externalSignal?: AbortSignal): {
  controller: AbortController
  cleanup: () => void
} {
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (externalSignal?.aborted) {
    controller.abort()
  }
  else {
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true })
  }
  const timeoutId = setTimeout(() => controller.abort(), Math.max(1, timeoutSeconds) * 1000)
  return {
    controller,
    cleanup: () => {
      clearTimeout(timeoutId)
      externalSignal?.removeEventListener("abort", onExternalAbort)
    },
  }
}

function wrapRequestError(error: any, externalSignal?: AbortSignal): Error {
  if (error?.name === "AbortError") {
    if (externalSignal?.aborted) return error
    return new Error("API 请求超时")
  }
  return error instanceof Error ? error : new Error(String(error))
}

export async function requestCanvasAiCompletion(
  input: CanvasAiConfigInput,
  request: CanvasAiCompletionRequest,
): Promise<string> {
  const config = resolveCanvasAiConfig(input)
  const url = resolveCanvasAiEndpoint(config.protocol, config.baseUrl, "completion")
  const headers = buildCanvasAiHeaders(config)
  const body = buildCanvasAiRequestBody(config, request)
  const { controller, cleanup } = createAbortController(config.requestTimeoutSeconds, request.signal)

  try {
    let response: Response
    try {
      response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    }
    catch (err) {
      throw wrapRequestError(err, request.signal)
    }

    if (!response.ok) {
      let errorText = ""
      try {
        errorText = await response.text()
      }
      catch {
        errorText = ""
      }
      throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`)
    }

    const data = await response.json()
    const content = extractCanvasAiResponseText(config.protocol, data).trim()
    if (!content) {
      throw new Error("AI 接口返回了空内容")
    }
    return content
  }
  finally {
    cleanup()
  }
}

export async function listCanvasAiModels(input: CanvasAiConfigInput, signal?: AbortSignal): Promise<string[]> {
  if (normalizeInputProtocol(input) === "siyuan") {
    const selection = getSiYuanProviderSelection(input, { requireModel: false })
    return getSiyuanAiProviderModelNames(selection.provider)
  }

  const config = resolveWithOptions(input, { requireModel: false })
  const url = resolveCanvasAiEndpoint(config.protocol, config.baseUrl, "models")
  const headers = buildCanvasAiHeaders(config)
  delete headers["Content-Type"]
  const { controller, cleanup } = createAbortController(config.requestTimeoutSeconds, signal)

  try {
    let response: Response
    try {
      response = await fetch(url, { method: "GET", headers, signal: controller.signal })
    }
    catch (err) {
      throw wrapRequestError(err, signal)
    }
    if (!response.ok) {
      let errorText = ""
      try {
        errorText = await response.text()
      }
      catch {
        errorText = ""
      }
      throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`)
    }
    const data = await response.json()
    const models: string[] = []
    const pushModel = (name: unknown) => {
      if (typeof name !== "string") return
      const trimmed = name.trim()
      if (trimmed && !models.includes(trimmed)) models.push(trimmed)
    }
    if (config.protocol === "openai" || config.protocol === "openai-responses" || config.protocol === "anthropic-messages") {
      for (const item of Array.isArray(data?.data) ? data.data : []) pushModel(item?.id)
    }
    else {
      for (const item of Array.isArray(data?.models) ? data.models : []) {
        const rawName = typeof item?.name === "string" ? item.name : ""
        pushModel(rawName.replace(/^models\//, ""))
      }
    }
    return models
  }
  finally {
    cleanup()
  }
}

export async function testCanvasAiConnection(input: CanvasAiConfigInput, signal?: AbortSignal): Promise<void> {
  await requestCanvasAiCompletion(input, {
    system: "You are a connectivity test. Reply with OK.",
    user: "Reply with OK.",
    temperature: 0,
    maxTokens: 32,
    signal,
  })
}
