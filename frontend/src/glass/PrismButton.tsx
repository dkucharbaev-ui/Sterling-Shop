import type { ComponentPropsWithoutRef } from 'react';
import { useGlassLens } from './usePickerGlass';
import './prism.css';

type PrismButtonProps = ComponentPropsWithoutRef<'button'> & {
  compact?: boolean;
  fluid?: boolean;
  loading?: boolean;
};

export function PrismButton({
  children, className = '', compact = false, fluid = false, loading = false, disabled, ...props
}: PrismButtonProps) {
  // Repeated plan and order actions use the static lens to avoid one GPU device per row.
  const lens = useGlassLens<HTMLSpanElement>(!compact, fluid ? 'fluid' : 'prism');
  return (
    <button
      type="button"
      {...props}
      className={`prism-button ${compact ? 'prism-button--compact' : ''} ${className}`}
      data-fluid={fluid || undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      <span ref={lens} className="prism-button__lens" aria-hidden="true" />
      {children}
    </button>
  );
}
