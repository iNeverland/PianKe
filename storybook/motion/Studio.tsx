import ActionButton from '@/components/common/ActionButton'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import './studio.css'

export function Field({
  label,
  value,
  min,
  max,
  step = 1,
  set,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  set: (n: number) => void
}) {
  const [draft, edit] = useState<string>()
  const update = (n: number) => {
    if (Number.isFinite(n) && n >= min && n <= max) set(n)
  }
  return (
    <div className="lab-field">
      <label>
        {label}
        <input
          type="number"
          value={draft ?? +value.toFixed(4)}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            edit(e.target.value)
            update(e.target.valueAsNumber)
          }}
          onBlur={() => edit(undefined)}
        />
      </label>
      <input
        type="range"
        aria-label={label + ' 滑块'}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </div>
  )
}

export function Copy({ text, label = '复制代码' }: { text: string; label?: string }) {
  const [feedback, set] = useState('')
  return (
    <ActionButton
      className="btn btn-secondary btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('已复制')
        } catch {
          set('请手动选择复制')
        }
        setTimeout(() => set(''), 1600)
      }}
    >
      {feedback || label}
    </ActionButton>
  )
}

export function Studio({
  title,
  subtitle,
  controls,
  duration,
  reset,
  children,
  code,
  params,
}: {
  title: string
  subtitle: string
  controls: ReactNode
  duration: number
  reset: () => void
  children: (ms: number) => ReactNode
  code: string
  params: string
}) {
  const reduced = useReducedMotion()
  const [ms, seek] = useState(0)
  const [run, setRun] = useState<{ from: number } | null>(null)
  const [loop, repeat] = useState(false)
  const [resetId, incrementReset] = useState(0)
  const handledReset = useRef(0)
  const begin = (from: number) => {
    seek(from)
    setRun({ from })
  }
  useLayoutEffect(() => {
    if (handledReset.current !== resetId || reduced) {
      seek(handledReset.current !== resetId ? 0 : duration)
      setRun(null)
    } else begin(0)
    handledReset.current = resetId
  }, [params, reduced, duration, resetId])
  useEffect(() => {
    if (!run) return
    const start = performance.now() - run.from
    let frame = 0
    const tick = (now: number) => {
      const t = Math.max(0, now - start)
      seek(Math.min(duration, loop ? t % (duration + 350) : t))
      if (t >= duration && !loop) setRun(null)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [run, duration, loop])
  return (
    <main className="pk lab">
      <small>04 / 动效　·　片刻</small>
      <h1>{title}</h1>
      <p>{subtitle}</p>
      <div className="lab-body">
        <section className="lab-screen">
          {children(ms)}
          <div className="pk-row">
            <input
              style={{ flex: 1 }}
              type="range"
              aria-label="时间轴"
              min={0}
              max={duration}
              value={Math.round(ms)}
              onChange={(e) => {
                setRun(null)
                seek(e.target.valueAsNumber)
              }}
            />
            <output>
              {Math.round(ms)} / {duration} ms
            </output>
          </div>
          <div className="pk-row">
            <ActionButton
              className="btn btn-secondary btn-sm"
              onClick={() => (run ? setRun(null) : begin(ms >= duration ? 0 : ms))}
            >
              {run ? '暂停' : '播放'}
            </ActionButton>
            <ActionButton className="btn btn-secondary btn-sm" onClick={() => begin(0)}>
              重播
            </ActionButton>
            <ActionButton
              className={loop ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
              aria-pressed={loop}
              onClick={() => {
                if (run) begin(ms)
                repeat(!loop)
              }}
            >
              循环
            </ActionButton>
            <ActionButton
              className="btn btn-secondary btn-sm"
              onClick={() => {
                reset()
                incrementReset((v) => v + 1)
                repeat(false)
                seek(0)
              }}
            >
              重置
            </ActionButton>
          </div>
          {reduced && <p>系统已开启减少动效，可手动播放。</p>}
        </section>
        <aside>{controls}</aside>
      </div>
      <div className="pk-row">
        <h2>开发交付</h2>
        <Copy text={params} label="复制参数" />
        <Copy text={code} />
      </div>
      <pre>{code}</pre>
    </main>
  )
}

export function Track({
  label,
  t,
  mode = '位移',
  secondary = false,
  scale = 1,
}: {
  label: string
  t: number
  mode?: string
  secondary?: boolean
  scale?: number
}) {
  return (
    <div className="lab-track">
      <div>{label}</div>
      <div className="lab-rail">
        <i
          style={{
            background: secondary ? 'var(--text-secondary)' : 'var(--accent)',
            left: mode === '位移' ? t * scale * 100 + '%' : '50%',
            transform: 'translateX(-50%) scale(' + (mode === '缩放' ? 0.3 + 0.7 * t : 1) + ')',
            opacity: mode === '透明度' ? Math.max(0, Math.min(1, t)) : 1,
          }}
        />
      </div>
    </div>
  )
}

export function Graph({
  curves,
  progress,
  children,
  padding = 58,
}: {
  curves: ((x: number) => number)[]
  progress: number
  padding?: number
  children?: ReactNode
}) {
  return (
    <svg
      className="lab-graph"
      viewBox={[-16, -padding, 332, 180 + 2 * padding].join(' ')}
      aria-label="横轴为时间，纵轴为进度"
    >
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={'M' + i * 50 + ' 0v180 M0 ' + i * 30 + 'h300'} stroke="var(--border)" />
      ))}
      {curves.map((curve, i) => (
        <polyline
          key={i}
          points={Array.from({ length: 301 }, (_, x) => x + ',' + (180 - 180 * curve(x / 300))).join(' ')}
          fill="none"
          stroke={i ? 'var(--text-muted)' : 'var(--accent-text)'}
          strokeWidth={i ? 1.4 : 2.5}
          strokeDasharray={i ? '5 4' : undefined}
        />
      ))}
      <path d={'M' + 300 * progress + ' 0v180'} stroke="var(--text-secondary)" strokeDasharray="3 3" />
      <circle cx={progress * 300} cy={180 - 180 * curves[0](progress)} r={4} fill="var(--accent-text)" />
      {children}
    </svg>
  )
}
