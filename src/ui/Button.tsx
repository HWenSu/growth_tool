import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-accent font-medium text-on-accent hover:opacity-90',
  secondary: 'border border-line-strong hover:bg-raised',
  danger: 'text-danger hover:bg-raised',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = 'secondary', className = '', type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={`min-h-11 shrink-0 rounded-lg px-4 disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export const inputClass =
  'block min-h-11 w-full rounded-lg border border-line-strong bg-raised px-3 text-base placeholder:text-muted';
