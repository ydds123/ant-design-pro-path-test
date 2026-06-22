import { createStyles } from 'antd-style';

export const useStyles = createStyles(({ token }) => ({
  sectionHeader: {
    background: token.colorPrimaryBg,
    borderLeft: `3px solid ${token.colorPrimary}`,
    padding: '6px 12px',
    marginBottom: 16,
    fontWeight: 600,
    color: token.colorPrimary,
  },
}));

export default useStyles;
