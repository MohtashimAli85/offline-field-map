'use client';

import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from '@ui-sdk/react/slider';
import styles from './SliderField.module.css';

type Props = {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  formatValue?: (value: number) => string;
};

export function SliderField({ label, value, onValueChange, min, max, step = 1, formatValue }: Props) {
  return (
    <Field className={styles.field}>
      <Slider
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          if (typeof next === 'number') onValueChange(next);
        }}
        className={styles.slider}
      >
        <div className={styles.header}>
          <FieldLabel className={styles.label}>{label}</FieldLabel>
          {formatValue ? <span className={styles.value}>{formatValue(value)}</span> : <SliderValue className={styles.value} />}
        </div>
        <SliderControl className={styles.control}>
          <SliderTrack className={styles.track}>
            <SliderIndicator className={styles.indicator} />
            <SliderThumb aria-label={label} className={styles.thumb} />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </Field>
  );
}
