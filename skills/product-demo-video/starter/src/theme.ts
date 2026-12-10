// Design tokens for every scene. Change colours and sizes here, not inside components, so a
// whole film can be restyled in one place.
//
// Text sizes are at 1920x1080. A viewer watches the share copy at 1600x900 or smaller, often on
// a laptop, so nothing that carries meaning goes below MIN_TEXT. Vendor console cards use the
// same sizes as the product's own screens: a small vendor card next to a large product page
// reads as "the vendor is unimportant" and the viewer cannot read it anyway.

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const MIN_TEXT = 22; // labels, table headers, small print that must be read
export const BODY = 26; // table rows, chat messages, card body
export const HEADING = 36; // card titles
export const DISPLAY = 64; // title cards, end card

export const color = {
  ink: '#18203a',
  inkSoft: '#4d5672',
  inkFaint: '#6b7290',
  line: '#e4e7ef',
  paper: '#ffffff',
  paperSoft: '#f6f7fa',
  // background gradient (light stage) and the dark stage behind title cards
  bgTop: '#7f9cf2',
  bgMid: '#a3abf3',
  bgBottom: '#c1b8f1',
  night: '#0b1f5c',
  nightEdge: '#06143d',
  // product accent: the product's own screens and the end card
  product: '#3355d6',
  productSoft: '#e8edfd',
  productDark: '#0f1424',
  // vendor console accent: neutral on purpose, so no real vendor is imitated
  vendor: '#2b4a6f',
  vendorSoft: '#e9eef5',
  // meanings: use only for these
  good: '#1f7a4d',
  goodSoft: '#e3f4ea',
  bad: '#c0392b',
  badSoft: '#fde4e0',
  warn: '#b7791f',
  warnSoft: '#fdf1dc',
  highlight: 'rgba(255,196,64,.55)',
  ring: '#ff9f1c',
  pulse: '#ffb020',
};

export const radius = {card: 24, row: 12, pill: 999};
export const shadow = {
  card: '0 30px 70px rgba(20,30,90,.22), 0 0 0 1px rgba(20,30,90,.05)',
  lifted: '0 40px 90px rgba(10,20,80,.32), 0 0 0 1px rgba(20,30,90,.06)',
  chip: '0 12px 28px rgba(20,20,60,.28)',
};
