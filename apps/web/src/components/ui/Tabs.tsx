'use client';

import type { ReactNode } from 'react';
import {
  Tabs as UiTabs,
  TabsList as UiTabsList,
  TabsPanel as UiTabsPanel,
  TabsTab as UiTabsTab,
} from '@ui-sdk/react/tabs';
import styles from './Tabs.module.css';

export function Tabs({
  value,
  onValueChange,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <UiTabs
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
      className={styles.tabs}
    >
      {children}
    </UiTabs>
  );
}

export function TabsList({ ariaLabel, children }: { ariaLabel: string; children: ReactNode }) {
  return (
    <UiTabsList aria-label={ariaLabel} className={styles.list}>
      {children}
    </UiTabsList>
  );
}

export function TabsTab({ value, children }: { value: string; children: ReactNode }) {
  return (
    <UiTabsTab value={value} className={styles.tab}>
      {children}
    </UiTabsTab>
  );
}

export function TabsPanel({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <UiTabsPanel value={value} className={[styles.panel, className].filter(Boolean).join(' ')}>
      {children}
    </UiTabsPanel>
  );
}
