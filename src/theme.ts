import { createTheme, type MantineColorsTuple } from '@mantine/core'

const plum: MantineColorsTuple = ['#faeef8', '#f1dcee', '#e2b7dc', '#d28fc9', '#c46db9', '#b553a9', '#a23a97', '#8b2f81', '#7d2474', '#5f1758']

export const theme = createTheme({
  primaryColor: 'plum',
  primaryShade: 6,
  colors: { plum },
  fontFamily: "'Inter Variable', Inter, system-ui, sans-serif",
  headings: { fontFamily: "'Inter Variable', Inter, system-ui, sans-serif", fontWeight: '650' },
  defaultRadius: 8,
  cursorType: 'pointer',
})
