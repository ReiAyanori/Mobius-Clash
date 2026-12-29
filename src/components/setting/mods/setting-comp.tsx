import { ChevronRightRounded } from '@mui/icons-material'
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
} from '@mui/material'
import CircularProgress from '@mui/material/CircularProgress'
import React, { ReactNode, useId, useState } from 'react'

import { showNotice } from '@/services/notice-service'
import isAsyncFunction from '@/utils/is-async-function'

interface ItemProps {
  'data-setting-target'?: string
  label: ReactNode
  extra?: ReactNode
  children?: ReactNode
  secondary?: ReactNode
  onClick?: () => void | Promise<any>
}

export const SettingItem: React.FC<ItemProps> = ({
  'data-setting-target': searchTarget,
  label,
  extra,
  children,
  secondary,
  onClick,
}) => {
  const clickable = !!onClick
  const labelId = useId()
  const primary = (
    <Box className="settings-row__label">
      <span id={labelId}>{label}</span>
      {!clickable && extra ? extra : null}
    </Box>
  )

  const [isLoading, setIsLoading] = useState(false)
  const handleClick = async () => {
    if (!onClick) return
    const loading = isAsyncFunction(onClick)
    if (loading) setIsLoading(true)
    try {
      await onClick()
    } catch (error) {
      showNotice.error(error)
    } finally {
      if (loading) setIsLoading(false)
    }
  }

  return clickable ? (
    <ListItem
      component="div"
      className="settings-row settings-row--action"
      data-setting-target={searchTarget}
      disablePadding
    >
      <ListItemButton
        className="settings-row__action"
        onClick={handleClick}
        disabled={isLoading}
        aria-labelledby={labelId}
        aria-busy={isLoading}
      >
        <ListItemText primary={primary} secondary={secondary} />
        {isLoading ? (
          <CircularProgress color="inherit" size={18} />
        ) : (
          <ChevronRightRounded className="settings-row__chevron" />
        )}
      </ListItemButton>
      {extra && <Box className="settings-row__extra">{extra}</Box>}
    </ListItem>
  ) : (
    <ListItem
      component="div"
      className="settings-row"
      data-setting-target={searchTarget}
      role="group"
      aria-labelledby={labelId}
    >
      <ListItemText primary={primary} secondary={secondary} />
      {children && <Box className="settings-row__controls">{children}</Box>}
    </ListItem>
  )
}

export const SettingList: React.FC<{
  title: string
  children: ReactNode
}> = ({ title, children }) => {
  const id = useId()
  return (
    <section className="settings-section" aria-labelledby={id}>
      <header className="settings-section__heading">
        <h2 id={id}>{title}</h2>
      </header>
      <List component="div" className="settings-section__rows" disablePadding>
        {children}
      </List>
    </section>
  )
}
