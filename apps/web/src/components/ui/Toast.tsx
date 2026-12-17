'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Toast as UiToast,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from '@ui-sdk/react/toast';
import styles from './Toast.module.css';

type ToastApi = {
  show: (message: string) => void;
};

const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toaster] = useState(() => createToaster());

  useEffect(() => {
    return () => {
      toaster.dismiss();
    };
  }, [toaster]);

  return (
    <ToastContext.Provider value={{ show: (message) => { toaster(message); } }}>
      {children}
      <ToastRegion toaster={toaster} className={styles.region} side="top" align="center">
        {() => (
          <UiToast className={styles.toast}>
            <ToastTitle className={styles.title} />
            <ToastDescription />
          </UiToast>
        )}
      </ToastRegion>
    </ToastContext.Provider>
  );
}
