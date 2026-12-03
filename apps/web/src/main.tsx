import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import Room from './routes/room'
import Start from './routes/start'

import './styles/theme.css'
import './styles.css'

const router = createBrowserRouter([
  {
    path: '/',
    element: <Start />,
  },
  {
    path: '/room',
    element: <Room />,
  },
])

const root = document.getElementById('root') as HTMLElement
ReactDOM.createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
