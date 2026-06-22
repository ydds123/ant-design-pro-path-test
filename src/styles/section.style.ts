import { createStyles } from 'antd-style';

/**
 * Shared form section header style.
 * Usage: const { styles } = useStyles(); <div className={styles.section}>标题</div>
 */
export const useStyles = createStyles(({ token }) => ({
  section: {
    background: token.colorPrimaryBg,
    borderLeft: `3px solid ${token.colorPrimary}`,
    padding: '6px 12px',
    marginBottom: 16,
    fontWeight: 600,
    color: token.colorPrimary,
  },
}));

export default useStyles;
