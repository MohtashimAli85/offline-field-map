'use client';

import type { ReactNode } from 'react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@ui-sdk/react/drawer';
import styles from './Sheet.module.css';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
};

export function Sheet({ open, onOpenChange, title, description, children }: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="bottom" modal={false}>
      <DrawerContent className={styles.content} initialFocus="content">
        <div className={styles.handle} aria-hidden="true" />
        <DrawerTitle className={styles.srOnly}>{title}</DrawerTitle>
        {description ? <DrawerDescription className={styles.srOnly}>{description}</DrawerDescription> : null}
        <div className={styles.body}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
