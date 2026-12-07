import { createTheme, type MantineColorsTuple } from '@mantine/core';

/** Tailwind-style sky scale; shade 7 (#0369a1) is the reference's link colour, shade 2 (#bae6fd) its button blue. */
const sky: MantineColorsTuple = ['#f0f9ff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0ea5e9', '#0284c7', '#0369a1', '#075985', '#0c4a6e'];

export const theme = createTheme({
  fontFamily: '"Times New Roman", Times, serif',
  headings: { fontFamily: '"Times New Roman", Times, serif', fontWeight: '700' },
  primaryColor: 'sky',
  primaryShade: 7,
  colors: { sky },
  radius: { xs: '6px', sm: '8px', md: '12px', lg: '16px', xl: '16px' },
  defaultRadius: 'md',
  black: '#10243a',
  focusRing: 'auto',
  respectReducedMotion: true,
});
