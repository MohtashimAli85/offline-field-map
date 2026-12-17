'use client';

import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import styles from './SelectField.module.css';

type Option = {
  value: string;
  label: string;
};

type Props = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  name?: string;
  placeholder?: string;
};

export function SelectField({ label, value, onValueChange, options, name, placeholder }: Props) {
  return (
    <Field name={name} className={styles.field}>
      <FieldLabel className={styles.label}>{label}</FieldLabel>
      <Select value={value} onValueChange={(next) => { if (typeof next === 'string') onValueChange(next); }}>
        <SelectTrigger className={styles.trigger}>
          <SelectValue placeholder={placeholder} />
          <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </SelectTrigger>
        <SelectContent className={styles.content}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className={styles.item}>
              <span>{option.label}</span>
              <SelectItemIndicator className={styles.indicator}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M3 8l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
