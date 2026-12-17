'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import styles from './Field.module.css';

type Props = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  name?: string;
  placeholder?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  description?: ReactNode;
  inputProps?: Omit<ComponentPropsWithoutRef<typeof Input>, 'value' | 'onValueChange' | 'name' | 'placeholder' | 'type' | 'required' | 'disabled'>;
};

export function TextField({
  label,
  value,
  onValueChange,
  name,
  placeholder,
  type = 'text',
  required,
  disabled,
  description,
  inputProps,
}: Props) {
  return (
    <Field name={name} disabled={disabled} className={styles.field}>
      <FieldLabel className={styles.label}>{label}</FieldLabel>
      <Input
        {...inputProps}
        className={styles.control}
        type={type}
        value={value}
        onValueChange={(next) => onValueChange(next)}
        placeholder={placeholder}
        required={required}
      />
      {description ? <FieldDescription className={styles.description}>{description}</FieldDescription> : null}
    </Field>
  );
}
