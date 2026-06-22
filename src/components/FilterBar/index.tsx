import type { CSSProperties, ReactNode } from 'react';

interface FilterBarProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export const FilterBar: React.FC<FilterBarProps> = ({ children, className, style }) => (
  <div
    className={className}
    style={{
      marginBottom: 16,
      padding: 16,
      background: '#fff',
      borderRadius: 6,
      ...style,
    }}
  >
    {children}
  </div>
);

export default FilterBar;
