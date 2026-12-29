export interface WorkItem {
  id: string;
  title: string;
  note?: string;
  text: string;
  year: string;
  client: string;
  role: string;
  craftNote: string;
  deliverables: string;
  highlights: string[];
  image: string;
}

export interface CraftItem {
  title: string;
  text: string;
}

export interface StoryItem {
  year: string;
  title: string;
  text: string;
}

export const SITE = {
  name: 'Rohith Acharya',
  heroLeftWord: 'ROH',
  heroRightWord: 'ITH',
  email: 'rohithrajkumaracharya@gmail.com',
  phoneDisplay: '+91 94493 99228',
  phoneHref: 'tel:9449399228',
  whatsappHref:
    'https://wa.me/919449399228?text=Hi%20Rohith%2C%20I%20would%20love%20to%20discuss%20a%20custom%20website%20for%20my%20brand.',
  location: 'Bengaluru & Worldwide',
  brushes: 12,
  swarm: 42,
} as const;

export const PAINT = {
  canvas: '#F1F2F0',
  blue: '#1C2FD0',
  blueLight: '#3E63FF',
  blueDeep: '#101A86',
  yellow: '#FFC20E',
  yellowLight: '#FFDE45',
  orange: '#FF8A12',
  red: '#E5391B',
  redLight: '#FF6A3C',
  redDeep: '#A81C10',
  green: '#0B7F5C',
  rose: '#D22B66',
  violet: '#6432C4',
  white: '#FBFBF7',
  graphite: '#3A3A42',
} as const;

export const TUBES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['Blue', PAINT.blue, PAINT.blueLight, PAINT.blueDeep],
  ['Yellow', PAINT.yellow, PAINT.yellowLight, PAINT.orange],
  ['Red', PAINT.red, PAINT.redLight, PAINT.redDeep],
  ['Green', PAINT.green, '#2FB98A', '#064A37'],
  ['Rose', PAINT.rose, '#FF6E9C', '#8F1540'],
  ['Brown', '#8A4B2A', '#B9723F', '#4F2713'],
  ['Black', '#191A24', '#363848', '#08080C'],
  ['White', '#FBFBF7', '#FFFFFF', '#E4E7F2'],
];

export const PICTURES_MAP: Record<string, { paint?: string; pencil: string }> = {
  hero: {
    paint: '/assets/paint/rohith-hero-paint.webp?v=2',
    pencil: '/assets/paint/rohith-hero-pencil.webp?v=2',
  },
  front: {
    pencil: '/assets/paint/rohith-front-pencil.webp?v=2',
  },
  'botanical-grid': {
    paint: '/assets/paint/botanical-grid-paint.webp',
    pencil: '/assets/paint/botanical-grid-pencil.webp',
  },
  'monsoon-ink': {
    paint: '/assets/paint/monsoon-ink-paint.webp',
    pencil: '/assets/paint/monsoon-ink-pencil.webp',
  },
  'kala-studio': {
    paint: '/assets/paint/kala-studio-paint.webp',
    pencil: '/assets/paint/kala-studio-pencil.webp',
  },
  'chitra-type': {
    paint: '/assets/paint/chitra-type-paint.webp',
    pencil: '/assets/paint/chitra-type-pencil.webp',
  },
};

export const WORK: WorkItem[] = [
  {
    id: 'botanical-grid',
    title: 'Botanical Grid',
    note: 'Custom Theme',
    text: 'A bespoke editorial flora archive uniting hand-painted botanical artwork, gentle scroll choreography, and a fast reading room.',
    year: '2025',
    client: 'Vanam Press, Bengaluru',
    role: 'Artist & Web Designer',
    deliverables: 'Custom Website, Botanical Artwork, Scroll Choreography',
    craftNote:
      'Over forty botanical plates were sketched in terracotta and teal gouache around the publisher’s calm heritage theme, then engineered as a crisp, mobile-ready archive.',
    highlights: [
      '100% custom visual theme tailored to the publisher’s print books',
      'Hand-painted artwork seamlessly paired with responsive editorial layout',
      'Smooth, lightweight browsing built without bloated page templates',
    ],
    image: '/assets/paint/botanical-grid-paint.webp',
  },
  {
    id: 'monsoon-ink',
    title: 'Monsoon Ink',
    note: 'Scroll Motion',
    text: 'A sensory fragrance launch site where wet ink washes ripple behind the bottles in response to scroll speed and touch.',
    year: '2024',
    client: 'Aranya Fragrance Studio',
    role: 'Creative Direction & Motion Web Design',
    deliverables: 'Launch Microsite, Interactive Ink Motion, Mobile Experience',
    craftNote:
      'Built to capture the mood of rain on warm glass—scroll velocity drives damped teal and ochre wash currents so visitors feel the scent story before reading a word.',
    highlights: [
      'Custom scroll-linked motion tuned to the brand’s atmospheric theme',
      'Fluid desktop and mobile experience running smoothly at 60fps',
      'Clear conversion path turning impressed visitors into buyers',
    ],
    image: '/assets/paint/monsoon-ink-paint.webp',
  },
  {
    id: 'kala-studio',
    title: 'Kala Studio System',
    note: 'E-Commerce',
    text: 'A warm stoneware storefront and modular design system built for a collective of ceramicists and printmakers across South India.',
    year: '2024',
    client: 'Kala Collective',
    role: 'Brand Web Design & Systems Architecture',
    deliverables: 'Storefront Website, Custom Design Tokens, Product Templates',
    craftNote:
      'Every surface, colour, and typeface was mixed to echo clay and saffron—giving the collective’s handmade vessels a gallery-grade online shop ready for global shipping.',
    highlights: [
      'Warm, accessible colour system built around authentic craft photography',
      'Easy-to-update storefront structure for seasonal small-batch drops',
      'Designed to feel unmistakable to both local and international buyers',
    ],
    image: '/assets/paint/kala-studio-paint.webp',
  },
  {
    id: 'chitra-type',
    title: 'Chitra Type Specimen',
    note: 'Interactive',
    text: 'A playful interactive playground where visitors test expressive display typography by painting inside real letterforms.',
    year: '2023',
    client: 'Studio Showcase Release',
    role: 'Concept, Lettering & Interactive Engineering',
    deliverables: 'Interactive Web Experience, Live Bristle Mask Engine',
    craftNote:
      'Uses real-time glyph masking to clip wet-bristle strokes cleanly inside custom lettering—the same bespoke animation craft ready to make your next website stand out.',
    highlights: [
      'Real-time interactive canvas built directly inside the browser',
      'Tactile brush physics that turn passive visitors into engaged fans',
      'Fast, self-contained front-end code with zero heavy plugins',
    ],
    image: '/assets/paint/chitra-type-paint.webp',
  },
];

export const CRAFT_LIST: CraftItem[] = [
  {
    title: 'Custom Themed Websites',
    text: 'Portfolios, cafes, boutiques, studios, and SaaS launches designed from a blank canvas around the exact theme you love.',
  },
  {
    title: 'Signature Animations',
    text: 'Scroll-driven stories, live WebGL scenes, and tactile micro-interactions that stop visitors in their tracks.',
  },
  {
    title: 'Local & Global Friendly',
    text: 'Clear, reliable communication across time zones—partnering with businesses in Bengaluru and founders worldwide.',
  },
  {
    title: 'Fast, Handcrafted Code',
    text: 'Mobile-first, accessible, and built to load fast with zero cookie-cutter templates or clunky page builders.',
  },
];

export const STORY: StoryItem[] = [
  {
    year: '01',
    title: 'Your favourite theme',
    text: 'Tell me the mood, colours, film, era, or story you love—we turn your vision into a clear creative direction.',
  },
  {
    year: '02',
    title: 'Art & layout sketches',
    text: 'As both artist and web designer, I sketch your screens, artwork, and typography by hand before writing a line of code.',
  },
  {
    year: '03',
    title: 'Animations that fit',
    text: 'Scroll choreography, smooth transitions, and custom interactive moments designed specifically for your brand.',
  },
  {
    year: '04',
    title: 'Built clean & fast',
    text: 'Responsive on phones, crisp on large displays, accessible, and tuned so visitors stay engaged and reach out.',
  },
  {
    year: '05',
    title: 'Ready to launch',
    text: 'Delivered on time for local businesses and international clients—with easy handover and post-launch support.',
  },
];
