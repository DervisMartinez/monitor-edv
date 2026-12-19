import { FlexStyle, Platform, ViewStyle } from 'react-native';

/**
 * Returns a responsive CSS Grid style on Web so multi-column cards and KPI rows
 * align flush edge-to-edge and never stretch orphan cards in the final row.
 */
export const getWebGridStyle = (columns: number, gap = 14): ViewStyle => {
  const safeCols = Math.max(1, Math.floor(columns));
  if (Platform.OS === 'web') {
    return {
      display: 'grid',
      gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))`,
      gap,
      width: '100%',
      alignSelf: 'stretch',
    } as unknown as ViewStyle;
  }
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap,
  };
};

/**
 * Computes responsive column counts, optionally clamping to the item count
 * so single-item or two-item views do not leave wide blank columns on desktop.
 */
export const getResponsiveColumns = (
  windowWidth: number,
  options: {
    mobile?: number;
    tablet?: number;
    desktop: number;
    tabletBreakpoint?: number;
    desktopBreakpoint?: number;
    itemCount?: number;
  }
): number => {
  const {
    mobile = 1,
    tablet = 2,
    desktop,
    tabletBreakpoint = 768,
    desktopBreakpoint = 1120,
    itemCount,
  } = options;

  let cols = desktop;
  if (windowWidth < tabletBreakpoint) {
    cols = mobile;
  } else if (windowWidth < desktopBreakpoint) {
    cols = tablet;
  }

  if (typeof itemCount === 'number' && itemCount > 0 && itemCount < cols) {
    return itemCount;
  }
  return Math.max(1, cols);
};

/**
 * Ensures flexbox table headers and cells share identical column proportions
 * and shrink cleanly instead of being pushed sideways by unbroken strings.
 */
export const tableColStyle = (flexWeight: number): FlexStyle => ({
  flexGrow: flexWeight,
  flexShrink: 1,
  flexBasis: 0,
  minWidth: 0,
});
