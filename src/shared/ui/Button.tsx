import { Button as MantineButton, type ButtonProps as MantineButtonProps } from '@mantine/core';
import type { ComponentPropsWithoutRef } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

type Props = Omit<MantineButtonProps, 'variant' | 'classNames' | 'color'> &
  Omit<ComponentPropsWithoutRef<'button'>, keyof MantineButtonProps> & { variant?: Variant; block?: boolean };

/** Mantine button restyled with the reference's .primary / .secondary / .danger classes. */
export function Button({ variant = 'primary', block, className, ...rest }: Props) {
  return (
    <MantineButton
      {...rest}
      className={[variant, block ? 'block-btn' : '', className].filter(Boolean).join(' ')}
    />
  );
}
