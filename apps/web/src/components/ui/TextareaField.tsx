'use client';

import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Textarea } from '@ui-sdk/react/textarea';
import styles from './Field.module.css';

type Props = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  name?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  description?: ReactNode;
  rows?: number;
};

export function TextareaField({
  label,
  value,
  onValueChange,
  name,
  placeholder,
  required,
  disabled,
  description,
  rows = 3,
}: Props) {
  return (
    <Field name={name} disabled={disabled} className={styles.field}>
      <FieldLabel className={styles.label}>{label}</FieldLabel>
      <Textarea
        className={styles.control}
        value={value}
        onValueChange={(next) => onValueChange(next)}
        placeholder={placeholder}
        required={required}
        rows={rows}
      />
      {description ? <FieldDescription className={styles.description}>{description}</FieldDescription> : null}
    </Field>
  );
}
