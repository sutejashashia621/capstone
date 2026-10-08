import { cn } from '../../lib/format'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'dark'
  | 'danger'
  | 'light'
  | 'light-outline'

export type ButtonSize = 'sm' | 'md' | 'lg'

const BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,border-color,color,transform,box-shadow] duration-200 ease-fluid active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white shadow-[0_14px_26px_-16px_rgba(20,58,53,0.9)] hover:bg-brand-800',
  secondary:
    'border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400 hover:bg-zinc-50',
  ghost: 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
  dark: 'bg-zinc-900 text-white hover:bg-zinc-800',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  light: 'bg-white text-brand-900 hover:bg-brand-50 shadow-[0_14px_26px_-18px_rgba(0,0,0,0.6)]',
  'light-outline': 'border border-white/25 text-white hover:border-white/50 hover:bg-white/10',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-[0.9375rem]',
  lg: 'h-12 px-7 text-base',
}

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className)
}
