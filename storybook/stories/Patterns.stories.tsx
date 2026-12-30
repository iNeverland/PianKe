import { useState } from 'react'
import LoadingSkeleton from '@/components/common/LoadingSkeleton'
import EmptyState from '@/components/common/EmptyState'
import ErrorState from '@/components/common/ErrorState'
import ActionButton from '@/components/common/ActionButton'
import Modal from '@/components/common/Modal'
import Toast, { showToast } from '@/components/common/Toast'
import { Input } from '@arco-design/web-react'

export default { id: '06-patterns｜设计模式-library-片库', title: '06 设计模式/片库' }
const states = ['导航', '加载', '空状态', '错误', '成功', '表单', '搜索', '二次确认']
export const Library = { name: '片库状态', render: LibraryDemo }
function LibraryDemo() {
  const [state, set] = useState(6)
  const [q, change] = useState('')
  const [open, toggle] = useState(false)
  const [saved, save] = useState('远方来信')
  const submit = () => {
    save(q.trim())
    change('')
    set(4)
    showToast('影片已添加')
  }
  return (
    <main className="pk">
      <small>06 / 设计模式</small>
      <h1>片库状态</h1>
      <nav className="pk-row" aria-label="选择页面状态">
        {states.map((s, i) => (
          <button className="pk-control" key={s} aria-pressed={i === state} onClick={() => set(i)}>
            {s}
          </button>
        ))}
      </nav>
      <section className="pk-demo">
        {state === 0 && <Button label="前往搜索" action={() => set(6)} />}
        {state === 1 && <LoadingSkeleton />}
        {state === 2 && (
          <EmptyState title="片库还是空的" action={<Button label="添加影片" action={() => set(5)} />} />
        )}
        {state === 3 && <ErrorState onRetry={() => set(6)} />}
        {state === 4 && <p role="status">已保存《{saved}》</p>}
        {[5, 6].includes(state) && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (state === 5 && q.trim()) submit()
            }}
          >
            <label htmlFor="movie">{state === 5 ? '影片名称' : '搜索片库'}</label>
            <Input id="movie" value={q} onChange={change} className="form-input" allowClear />
            {state === 5 ? (
              <ActionButton className="btn btn-primary" type="submit" disabled={!q.trim()}>
                保存
              </ActionButton>
            ) : (
              <p role="status">
                {saved.includes(q.trim()) ? '《' + saved + '》' : '无匹配结果，尝试其他片名。'}
              </p>
            )}
          </form>
        )}
        {state === 7 && <Button label="移除影片" action={() => toggle(true)} />}
      </section>
      <Modal open={open} title="从片库移除？" onClose={() => toggle(false)}>
        <div className="pk-row">
          <Button label="取消" action={() => toggle(false)} />
          <Button
            label="确认移除"
            action={() => {
              toggle(false)
              set(2)
            }}
          />
        </div>
      </Modal>
      <Toast />
      <p>本地示例 · 表单和搜索使用虚构影片，切换状态不向云端发送请求。</p>
    </main>
  )
}
function Button({ label, action }: { label: string; action: () => void }) {
  return (
    <ActionButton className="btn btn-secondary" onClick={action}>
      {label}
    </ActionButton>
  )
}
