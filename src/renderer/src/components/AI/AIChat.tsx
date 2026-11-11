import { useState, useRef, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { Send, Bot, User, Sparkles, Trash2, BarChart3, AlertTriangle, Cpu } from 'lucide-react'
import type { ChatMessage, SystemContext } from '../../../../shared/types'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'

const ANALYSIS_HEADING = '**Análisis del sistema:**'

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function AIChat() {
  const { chatMessages, addChatMessage, clearChat, metrics, processes, settings, addNotification, setLoading, loading } = useAppStore()
  const [input, setInput] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const isChatLoading = loading['ai-chat']

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  const buildContext = (): SystemContext => ({
    metrics,
    recentActions: [],
    topProcesses: processes.slice(0, 5),
    issues: []
  })

  const handleSend = async () => {
    const text = input.trim()
    if (!text || isChatLoading) return

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: Date.now()
    }
    addChatMessage(userMsg)
    setInput('')
    setLoading('ai-chat', true)

    try {
      const context = buildContext()
      const allMessages = [...chatMessages, userMsg]
      const res = await window.electronAPI?.aiChat(allMessages, context) as { content: string; error?: string }

      const assistantMsg: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: res?.content ?? 'Sin respuesta',
        timestamp: Date.now()
      }
      addChatMessage(assistantMsg)
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al comunicarse con la IA' })
    } finally {
      setLoading('ai-chat', false)
    }
  }

  const handleAnalyze = async () => {
    setIsAnalyzing(true)
    try {
      const context = buildContext()
      const res = await window.electronAPI?.aiAnalyze(context) as {
        summary: string
        recommendations: string[]
        error?: string
      }
      if (res) {
        const lines = [
          ANALYSIS_HEADING,
          '',
          res.summary,
          '',
          '**Recomendaciones:**',
          ...res.recommendations.map((r, i) => `${i + 1}. ${r}`)
        ]
        const assistantMsg: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: lines.join('\n'),
          timestamp: Date.now()
        }
        addChatMessage(assistantMsg)
      }
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al analizar el sistema' })
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const suggestions = [
    '¿Por qué va lento mi PC?',
    '¿Qué proceso consume más recursos?',
    '¿Cómo puedo mejorar el arranque?',
    '¿Es seguro limpiar el registro?'
  ]

  return (
    <div className="flex h-[calc(100vh-120px)] flex-col gap-3">
      <div className="flex-shrink-0">
        <PageHeader
          title="Asistente IA"
          description="Diagnóstico inteligente del sistema con NVIDIA NIM"
          actions={
            <>
              <Button variant="primary" onClick={handleAnalyze} disabled={isAnalyzing}>
                <Sparkles size={14} className={isAnalyzing ? 'animate-pulse' : ''} />
                {isAnalyzing ? 'Analizando…' : 'Analizar sistema'}
              </Button>
              {chatMessages.length > 0 && (
                <Button onClick={clearChat}>
                  <Trash2 size={14} />
                  Limpiar chat
                </Button>
              )}
            </>
          }
        />
      </div>

      {!settings.nvidiaApiKey && (
        <div className="flex flex-shrink-0 items-center gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 px-3 py-2 text-xs text-fluent-warning">
          <AlertTriangle size={14} className="flex-shrink-0" />
          Modo offline · configura tu API key en Ajustes para recibir respuestas del modelo.
        </div>
      )}

      <div
        role="log"
        aria-label="Conversación con el asistente"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
      >
        {chatMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="w-full max-w-xl">
              <EmptyState
                icon={Bot}
                title="¿En qué puedo ayudarte?"
                description="Pregúntame sobre el estado de tu sistema o pide recomendaciones"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {suggestions.map((s) => (
                      <Button key={s} size="sm" onClick={() => setInput(s)}>
                        {s}
                      </Button>
                    ))}
                  </div>
                }
              />
            </div>
          </div>
        ) : (
          chatMessages.map((msg) => <ChatBubble key={msg.id} message={msg} />)
        )}

        {isChatLoading && (
          <div role="status" className="flex gap-2.5">
            <Avatar isUser={false} />
            <div className="rounded-fluentLg border border-fluent-border bg-fluent-surface px-3 py-3">
              <span className="sr-only">El asistente está escribiendo…</span>
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-fluent-accent"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="flex-shrink-0 rounded-fluentLg border border-fluent-border bg-fluent-surface p-2 transition-colors duration-150 focus-within:border-fluent-accent focus-within:ring-2 focus-within:ring-fluent-accent/25">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Pregunta sobre tu sistema… (Enter para enviar)"
          disabled={isChatLoading}
          rows={2}
          aria-label="Mensaje para el asistente"
          className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-fluent-text placeholder:text-fluent-textMuted focus:outline-none disabled:opacity-50"
        />
        <div className="mt-1 flex items-center justify-between gap-3 border-t border-fluent-border px-1.5 pt-2">
          <Badge tone="neutral" className="min-w-0 max-w-[16rem]">
            <Cpu size={11} className="flex-shrink-0" />
            <span className="min-w-0 truncate">{settings.aiModel}</span>
          </Badge>
          <span className="flex flex-shrink-0 items-center gap-2">
            <span className="hidden text-xs text-fluent-textMuted sm:inline">
              Shift+Enter · salto de línea
            </span>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSend}
              disabled={!input.trim() || isChatLoading}
            >
              <Send size={13} />
              Enviar
            </Button>
          </span>
        </div>
      </div>
    </div>
  )
}

function Avatar({ isUser }: { isUser: boolean }) {
  return (
    <div
      className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full ${
        isUser ? 'bg-fluent-card text-fluent-textMuted' : 'bg-fluent-accent text-fluent-onAccent'
      }`}
    >
      {isUser ? <User size={14} /> : <Bot size={14} />}
    </div>
  )
}

// The model answers with **bold** markers; render them instead of raw asterisks.
function renderEmphasis(text: string) {
  return text.split('**').map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'
  const isAnalysis = !isUser && message.content.startsWith(ANALYSIS_HEADING)
  const body = isAnalysis ? message.content.slice(ANALYSIS_HEADING.length).trimStart() : message.content
  return (
    <div className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}>
      <Avatar isUser={isUser} />
      <div
        className={`min-w-0 max-w-2xl rounded-fluentLg border px-3 py-2.5 ${
          isUser
            ? 'border-fluent-accent/20 bg-fluent-accent/10'
            : 'border-fluent-border bg-fluent-surface'
        }`}
      >
        {isAnalysis && (
          <p className="mb-2 flex items-center gap-1.5 border-b border-fluent-border pb-2 text-xs font-semibold text-fluent-text">
            <BarChart3 size={13} className="shrink-0 text-fluent-accent" />
            Análisis del sistema
          </p>
        )}
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-fluent-text">
          {renderEmphasis(body)}
        </pre>
        <p className={`mt-1.5 text-xs text-fluent-textMuted ${isUser ? 'text-right' : ''}`}>
          {new Date(message.timestamp).toLocaleTimeString()}
        </p>
      </div>
    </div>
  )
}
