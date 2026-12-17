'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Button as UiButton } from '@ui-sdk/react/button';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = Omit<ComponentPropsWithoutRef<typeof UiButton>, 'className' | 'children'> & {
  children: ReactNode;
  variant?: Variant;
  className?: string;
};

export function Button({ variant = 'primary', className, children, ...props }: Props) {
  const classes = [styles.button, styles[variant], className].filter(Boolean).join(' ');
  return (
    <UiButton {...props} className={classes}>
      {children}
    </UiButton>
  );
}
