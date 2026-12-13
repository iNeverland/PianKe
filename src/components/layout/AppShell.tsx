import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { PageContext, type PageMemory } from '@/hooks/usePageState';
import Sidebar from './Sidebar';
import TitleBar from './TitleBar';

export default function AppShell() {
  const [memory] = useState<PageMemory>(() => new Map());
  const { key, pathname } = useLocation();
  const navigate = useNavigate();
  const action = useNavigationType();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const add = () => { if (pathname !== '/movie/new') void navigate('/movie/new'); };
    window.addEventListener('new-movie', add);
    return () => window.removeEventListener('new-movie', add);
  }, [navigate, pathname]);

  useLayoutEffect(() => {
    const el = main.current!;
    const entry = memory.get(key) ?? new Map<string, unknown>();
    memory.set(key, entry);
    if (memory.size > 60) memory.delete(memory.keys().next().value!);
    const top = action === 'POP' ? Number(entry.get('scroll') ?? 0) : 0;
    el.scrollTop = 0;
    // 等待异步列表替换骨架屏后再恢复，避免被尚未撑开的容器截断。
    const observer = new MutationObserver(restore);
    function restore() {
      if (!el.querySelector('[data-page-ready]')) return;
      el.scrollTop = top;
      observer.disconnect();
    }
    if (top) {
      observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-page-ready'] });
      restore();
    }
    const remember = () => entry.set('scroll', el.scrollTop);
    el.addEventListener('scroll', remember);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', remember);
    };
  }, [key, action, memory]);

  return (
    <PageContext.Provider value={memory}>
      <div className="app-shell">
        <TitleBar />
        <div className="app-body">
          <Sidebar />
          <main className="main-content" ref={main}>
            <Outlet key={key} />
          </main>
        </div>
      </div>
    </PageContext.Provider>
  );
}
