import { createBrowserRouter, RouteObject } from 'react-router'

import Layout from './_layout'
import { routeItems } from './_navigation'

if (window.location.pathname !== '/')
  window.history.replaceState(null, '', '/' + window.location.search)

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: routeItems.map(
      (item) =>
        ({
          path: item.path,
          Component: item.Component,
        }) as RouteObject,
    ),
  },
])
