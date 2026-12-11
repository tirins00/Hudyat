import { Link } from 'react-router-dom';

const VARIANT_CLASSES = Object.freeze({
  primary: 'hudyat-btn-primary',
  accent: 'hudyat-btn-accent',
  secondary: 'hudyat-btn-secondary',
  danger: 'hudyat-btn-danger',
  evacuate: 'hudyat-btn-evacuate',
  dch: 'hudyat-btn-dch',
  success: 'hudyat-btn-success',
  ghost: 'hudyat-btn-ghost',
});

const SIZE_CLASSES = Object.freeze({
  md: '',
  sm: 'hudyat-btn-sm',
});

/**
 * Standardized HUDYAT Button primitive wrapping `.hudyat-btn` variants.
 * Enforces >= 48x48px touch targets and WCAG AA >= 4.5:1 contrast.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  to,
  type = 'button',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || '';
  const widthClass = fullWidth ? 'w-full' : '';
  const classes = ['hudyat-btn', variantClass, sizeClass, widthClass, className]
    .filter(Boolean)
    .join(' ');

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
