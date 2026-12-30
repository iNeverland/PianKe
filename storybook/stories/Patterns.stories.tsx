import { useArgs } from 'storybook/preview-api'
import Home from '@/pages/Home'
import MovieGrid from '@/components/movie/MovieGrid'
import { GridSkeleton } from '@/components/common/LoadingSkeleton'
import ErrorState from '@/components/common/ErrorState'
import { LibraryFrame } from './LibraryFrame'

export default { id: '06-patterns｜设计模式-library-片库', title: '06 设计模式/片库' }
export const Library = {
  name: '片库状态',
  args: { state: '首页' },
  argTypes: {
    state: { name: '页面状态', options: ['首页', '加载中', '空片库', '加载失败'], control: 'radio' },
  },
  render: function LibraryPreview({ state }: { state: string }) {
    const [, update] = useArgs()
    return (
      <LibraryFrame key={state}>
        {state === '加载中' ? (
          <GridSkeleton count={8} />
        ) : state === '空片库' ? (
          <MovieGrid movies={[]} emptyTitle="还没有添加影视" emptyDescription="点击右上角「添加」开始记录" />
        ) : state === '加载失败' ? (
          <ErrorState onRetry={() => update({ state: '首页' })} />
        ) : (
          <Home />
        )}
      </LibraryFrame>
    )
  },
}
