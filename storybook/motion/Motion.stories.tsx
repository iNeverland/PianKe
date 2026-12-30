import ActionButton from '@/components/common/ActionButton'
import Panel from '@/components/common/Panel'
import { useState, type CSSProperties, type PointerEvent } from 'react'
import { Field, Graph, Studio, Track } from './Studio'
import { bezierAt, springAt, toCompose, type Curve, type Spring as Model } from './physics'
import tokens from '../generated/tokens.json'

export default { id: '04-motion｜动效-studio-调试台', title: '04 动效/调试台' }
const ease = tokens.motion.easing.slice(13, -1).split(',').map(Number) as Curve
const curves: Record<string, Curve> = {
  进入: ease,
  标准: [0.4, 0, 0.2, 1],
  线性: [0, 0, 1, 1],
  回弹: [0.34, 1.56, 0.64, 1],
}
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
const presetLabels: Record<string, string> = {
  fastSpatial: '快速位移',
  spatial: '常规位移',
  slowSpatial: '缓慢位移',
  fastEffects: '快速反馈',
  effects: '常规反馈',
  slowEffects: '缓慢反馈',
}
const choices = (list: string[], value: string, set: (v: string) => void) => (
  <div className="pk-row">
    {list.map((v) => (
      <ActionButton
        key={v}
        className={v === value ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
        aria-pressed={v === value}
        onClick={() => set(v)}
      >
        {presetLabels[v] ?? v}
      </ActionButton>
    ))}
  </div>
)
function timing(ms: number, c: Curve, mode = '位移') {
  const property = mode === '透明度' ? 'opacity' : 'transform'
  const [a, b] =
    mode === '透明度'
      ? ['0', '1']
      : mode === '缩放'
        ? ["'scale(0.3)'", "'scale(1)'"]
        : ["'translateX(0)'", "'translateX(160px)'"]
  return `/* CSS */
transition: ${property} ${ms}ms cubic-bezier(${c.join(', ')});

/* Web Animations */
element.animate([{ ${property}: ${a} }, { ${property}: ${b} }],
  { duration: ${ms}, easing: 'cubic-bezier(${c.join(', ')})', fill: 'forwards' })

// Compose
tween<Float>(durationMillis = ${ms}, easing = CubicBezierEasing(${c.map((x) => x + 'f').join(', ')}))`
}
export const Duration = { name: '时长对比', render: DurationDemo }
function DurationDemo() {
  const [ms, set] = useState(tokens.motion.enter)
  const [mode, choose] = useState('位移')
  const [other, compare] = useState(480)
  return (
    <Studio
      title="时长对比"
      subtitle="三条轨道同时起步，只有时长不同。中间的轨道使用桌面进入时长。"
      duration={Math.max(ms, other, tokens.motion.enter)}
      reset={() => {
        set(tokens.motion.enter)
        compare(480)
        choose('位移')
      }}
      params={JSON.stringify({ ms, other, mode })}
      controls={
        <>
          {choices(['位移', '缩放', '透明度'], mode, choose)}
          <Field label="当前时长 ms" min={0} max={2400} step={10} value={ms} set={set} />
          <Field label="对照时长 ms" min={0} max={2400} step={10} value={other} set={compare} />
          <p>
            --motion-enter · {tokens.motion.enter} ms
            <br />
            --motion-exit · {tokens.motion.exit} ms
          </p>
        </>
      }
      code={timing(ms, ease, mode)}
    >
      {(time) => (
        <>
          {[ms, tokens.motion.enter, other].map((duration, i) => (
            <Track
              key={i}
              secondary={i !== 0}
              mode={mode}
              label={['当前', '进入', '对照'][i] + ' · ' + duration + ' ms'}
              t={duration ? bezierAt(time / duration, ease) : 1}
            />
          ))}
        </>
      )}
    </Studio>
  )
}

export const Bezier = { name: '贝塞尔曲线', render: BezierDemo }
function BezierDemo() {
  const [c, set] = useState<Curve>(ease)
  const [ref, compare] = useState('标准')
  const [ms, time] = useState(720)
  function change(index: number, n: number) {
    set((old) => old.map((v, i) => (i === index ? n : v)) as Curve)
  }
  function drag(e: PointerEvent<SVGCircleElement>, i: number) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const matrix = e.currentTarget.ownerSVGElement?.getScreenCTM()
    if (!matrix) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    const next = [...c] as Curve
    next[i] = +clamp(p.x / 300).toFixed(3)
    next[i + 1] = +clamp(1 - p.y / 180, -1, 2).toFixed(3)
    set(next)
  }
  return (
    <Studio
      title="贝塞尔曲线"
      subtitle="拖动圆点或输入坐标。横轴是时间，纵轴是进度，虚线为对照曲线。"
      duration={ms}
      params={'cubic-bezier(' + c.join(', ') + ')'}
      reset={() => {
        set(ease)
        compare('标准')
        time(720)
      }}
      code={timing(ms, c)}
      controls={
        <>
          <strong>曲线预设</strong>
          {choices(
            Object.keys(curves),
            Object.keys(curves).find((k) => String(curves[k]) === String(c)) || '',
            (v) => set(curves[v]),
          )}
          {c.map((v, i) => (
            <Field
              key={i}
              label={['X1', 'Y1', 'X2', 'Y2'][i]}
              value={v}
              set={(n) => change(i, n)}
              min={i % 2 ? -1 : 0}
              max={i % 2 ? 2 : 1}
              step={0.01}
            />
          ))}
          <Field label="时长 ms" min={60} max={2400} value={ms} set={time} />
          <strong>对照</strong>
          {choices(Object.keys(curves), ref, compare)}
        </>
      }
    >
      {(t) => (
        <>
          <Graph
            padding={Math.max(58, 14 + 180 * Math.max(-c[1], -c[3], c[1] - 1, c[3] - 1))}
            progress={t / ms}
            curves={[(x) => bezierAt(x, c), (x) => bezierAt(x, curves[ref])]}
          >
            {[0, 2].map((i) => (
              <g key={i}>
                <line
                  x1={i ? 300 : 0}
                  y1={i ? 0 : 180}
                  x2={300 * c[i]}
                  y2={180 * (1 - c[i + 1])}
                  stroke="var(--text-secondary)"
                />
                <circle
                  className="lab-handle"
                  cx={300 * c[i]}
                  cy={180 * (1 - c[i + 1])}
                  r={8}
                  onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                  onPointerMove={(e) => drag(e, i)}
                />
              </g>
            ))}
          </Graph>
          <Track label="当前曲线" t={bezierAt(t / ms, c)} />
          <Track secondary label={ref} t={bezierAt(t / ms, curves[ref])} />
        </>
      )}
    </Studio>
  )
}

const presets = tokens.spring
function fromPreset(name: string): Model {
  const { ratio, stiffness } = presets[name as keyof typeof presets]
  return { k: stiffness, c: 2 * ratio * Math.sqrt(stiffness), mass: 1, velocity: 0, distance: 160 }
}
export const Spring = { name: '弹簧响应', render: SpringDemo }
function SpringDemo() {
  const [p, set] = useState(() => fromPreset('spatial'))
  const [ref, compare] = useState('fastSpatial')
  const other = { ...fromPreset(ref), velocity: p.velocity, distance: p.distance }
  const { stiffness, dampingRatio } = toCompose(p)
  const field = (key: keyof Model, label: string, min: number, max: number, step = 1) => (
    <Field {...{ label, min, max, step }} value={p[key]} set={(v) => set({ ...p, [key]: v })} />
  )
  const period = 2500
  // Use one fitted scale for both the graph and the moving markers.
  const responses = [p, other].map((s) => (x: number) => springAt((x * period) / 1000, s))
  const samples = responses.flatMap((f) => Array.from({ length: 601 }, (_, n) => f(n / 600)))
  const low = Math.min(0, ...samples)
  const high = Math.max(p.distance, ...samples)
  const fit = (x: number) => (x - low) / (high - low)
  const code = `// Motion for React · px，px/s
<motion.div initial={{ x: 0 }} animate={{ x: ${p.distance} }}
  transition={{ type: 'spring', stiffness: ${p.k}, damping: ${+p.c.toFixed(5)}, mass: ${p.mass}, velocity: ${p.velocity} }} />

// Compose · Animatable<Float>，逻辑单位与速度需保持一致
offset.animateTo(targetValue = ${p.distance}f,
  animationSpec = spring(stiffness = ${+stiffness.toFixed(5)}f, dampingRatio = ${+dampingRatio.toFixed(5)}f),
  initialVelocity = ${p.velocity}f)`
  return (
    <Studio
      title="弹簧响应"
      subtitle="实线为当前参数，虚线为原生预设。观察前 2.5 秒，两条轨道共用自适应刻度。"
      duration={period}
      params={JSON.stringify(p)}
      reset={() => {
        set(fromPreset('spatial'))
        compare('fastSpatial')
      }}
      code={code}
      controls={
        <>
          {field('k', '刚度 k', 10, 5000)}
          {field('mass', '质量 m', 0.1, 6, 0.1)}
          {field('c', '阻尼 c', 0.01, Math.max(300, p.c), 0.01)}
          <Field
            label="阻尼比 ζ"
            min={0.01}
            max={Math.max(3, dampingRatio)}
            value={dampingRatio}
            step={0.01}
            set={(v) => set({ ...p, c: 2 * v * Math.sqrt(p.mass * p.k) })}
          />
          {field('velocity', '初始速度 /s', -800, 800)}
          {field('distance', '位移', 40, 320)}
          <strong>移动端对照</strong>
          {choices(Object.keys(presets), ref, compare)}
          <ActionButton className="btn btn-secondary btn-sm" onClick={() => set(fromPreset(ref))}>
            载入对照参数
          </ActionButton>
        </>
      }
    >
      {(t) => (
        <>
          <Graph progress={t / period} curves={responses.map((f) => (x) => fit(f(x)))} />
          {[p, other].map((s, i) => (
            <Track
              key={i}
              secondary={!!i}
              t={fit(springAt(t / 1000, s))}
              label={(i ? presetLabels[ref] : '当前') + ' · ' + springAt(t / 1000, s).toFixed(1)}
            />
          ))}
          <p>
            位移范围 {low.toFixed(1)} — {high.toFixed(1)}
            <br />
            单位质量刚度 k/m · {+stiffness.toFixed(2)}
            <br />
            阻尼比 c/(2√km) · {+dampingRatio.toFixed(3)}
          </p>
          <p>网页使用解析解。屏幕密度、取样与停止阈值影响原生结果，需在设备上复核。</p>
        </>
      )}
    </Studio>
  )
}

const scenes = ['淡入淡出', '滑动', '缩放', '弹窗', '抽屉', '底部弹层', '页面', '展开收起']
function style(i: number, t: number): CSSProperties {
  const y = (1 - t) * 100
  return [
    { opacity: clamp(t) },
    { transform: 'translateX(' + y + '%)' },
    { transform: 'scale(' + (0.75 + 0.25 * t) + ')' },
    { transform: 'scale(' + (0.9 + 0.1 * t) + ')', opacity: clamp(t) },
    { height: '100%', justifySelf: 'end', transform: 'translateX(' + y + '%)' },
    { width: '100%', alignSelf: 'end', transform: 'translateY(' + y + '%)' },
    { width: '100%', height: '100%', transform: 'translateX(' + y + '%)', opacity: clamp(t) },
    { overflow: 'hidden', height: Math.max(0, t * 145) + 'px', paddingBlock: 0, opacity: clamp(t) },
  ][i]
}
export const Transition = { name: '转场动画', render: TransitionDemo }
function TransitionDemo() {
  const [scene, choose] = useState('弹窗')
  const [ms, set] = useState(360)
  const [curve, select] = useState('进入')
  const i = scenes.indexOf(scene)
  return (
    <Studio
      title="转场与退出"
      subtitle="进入后停留 400 ms，再按相反方向退出。参数仅作演示。"
      duration={ms * 2 + 400}
      params={JSON.stringify({ scene, ms, curve })}
      reset={() => {
        set(360)
        choose('弹窗')
        select('进入')
      }}
      code={`const enter = panel.animate(${JSON.stringify([style(i, 0), style(i, 1)], null, 2)},
  { duration: ${ms}, easing: 'cubic-bezier(${curves[curve]})', fill: 'both' })
await enter.finished
setTimeout(() => enter.reverse(), 400)`}
      controls={
        <>
          {choices(scenes, scene, choose)}
          <Field label="单程时长 ms" value={ms} set={set} min={60} max={2000} />
          {choices(Object.keys(curves), curve, select)}
        </>
      }
    >
      {(time) => (
        <div className="lab-scene">
          <Panel
            className="form-section-card"
            style={style(i, bezierAt(Math.min(time, ms * 2 + 400 - time) / ms, curves[curve]))}
          >
            <h2>记录观影</h2>
            <p>本次进度已保存到日记。</p>
          </Panel>
        </div>
      )}
    </Studio>
  )
}
