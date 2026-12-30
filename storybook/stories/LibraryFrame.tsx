import type { ReactNode } from 'react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import AppShell from '@/components/layout/AppShell'
import MovieForm from '@/pages/MovieForm'
import Toast from '@/components/common/Toast'

// Data router required by MovieForm's unsaved-changes blocker. No OS navigation.
export function LibraryFrame({ children }: { children: ReactNode }) {
  const [router] = useState(() =>
    createMemoryRouter([
      {
        element: <AppShell />,
        children: [
          { path: '/movie/new', element: <MovieForm /> },
          { path: '*', element: children },
        ],
      },
    ]),
  )
  return (
    <>
      <RouterProvider router={router} />
      <Toast />
    </>
  )
}
