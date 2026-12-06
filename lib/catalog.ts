import type { StaticImageData } from 'next/image';

import heroStationeryImg from '@/src/assets/images/hero_stationery_studio_1795689057806.jpg';
import notebooksImg from '@/src/assets/images/dept_stationery_notebooks_1795689061337.jpg';
import printApparelImg from '@/src/assets/images/dept_print_apparel_1795689059990.jpg';
import readyGiftsImg from '@/src/assets/images/dept_ready_gifts_1795689058712.jpg';
import fountainPenImg from '@/src/assets/images/prod_fountain_pen_1795689064556.jpg';
import ceramicMugImg from '@/src/assets/images/prod_ceramic_mug_1795689062131.jpg';
import deskOrganizerImg from '@/src/assets/images/prod_desk_organizer_1795689061691.jpg';
import businessCardsImg from '@/src/assets/images/prod_business_cards_1795689062094.jpg';

export type Department = 'stationery' | 'printing' | 'gifts';
export type CatalogFilter = 'all' | 'stationery' | 'printing' | 'gifts-ready' | 'gifts-custom';
export type GiftSubType = 'ready' | 'custom';
export type PrintSurface = 'shirt' | 'notebook' | 'mug' | 'tote' | 'pen' | 'cards' | 'giftbox';
export type FontStyleId = 'serif' | 'sans' | 'mono' | 'italic';

export type ImagePresetKey =
  | 'notebooks'
  | 'apparel'
  | 'gifts'
  | 'pen'
  | 'mug'
  | 'desk'
  | 'cards'
  | 'hero';

export const IMAGE_PRESETS: Record<
  ImagePresetKey,
  { label: string; src: StaticImageData }
> = {
  notebooks: { label: 'Linen Notebooks', src: notebooksImg },
  pen: { label: 'Engraved Fountain Pen', src: fountainPenImg },
  desk: { label: 'Desk Organizer', src: deskOrganizerImg },
  apparel: { label: 'Custom T-Shirt & Tote', src: printApparelImg },
  mug: { label: 'Ceramic Coffee Mug', src: ceramicMugImg },
  cards: { label: 'Letterpress Cards', src: businessCardsImg },
  gifts: { label: 'Curated Gift Box', src: readyGiftsImg },
  hero: { label: 'Stationery Flat-Lay', src: heroStationeryImg },
};

export interface PrintColorOption {
  id: string;
  label: string;
  hex: string;
}

export interface CustomizationConfig {
  customText: string;
  subText?: string;
  fontStyle: FontStyleId;
  inkColor: string;
  placement: string;
  uploadedArtwork?: string | null;
  uploadedFileName?: string | null;
}

export interface ProductReview {
  id: string;
  author: string;
  role: string;
  rating: number;
  date: string;
  comment: string;
  photos?: string[];
  status?: 'approved' | 'pending' | 'hidden';
}

export interface ProductBadges {
  bestSeller?: boolean;
  recommended?: boolean;
  newArrival?: boolean;
}

export interface BulkSlab {
  minQty: number;
  discountPercent: number;
  label?: string;
}

export interface StoreAttributes {
  paperGsm?: string;
  packSize?: string;
  printMethod?: string;
  minOrderQty?: number;
  occasion?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  department: Department;
  departmentLabel: string;
  subcategory: string;
  giftType?: GiftSubType;
  price: number;
  originalPrice?: number;
  costPrice?: number;
  rating: number;
  reviewCount: number;
  image: StaticImageData | string;
  imagePresetKey?: ImagePresetKey;
  shortDescription: string;
  description: string;
  variants: {
    label: string;
    options: string[];
  };
  customizable: boolean;
  printSurface?: PrintSurface;
  placements?: string[];
  defaultCustomText?: string;
  customizationFee?: number;
  dispatchTime: string;
  inStock: boolean;
  stockCount: number;
  tag?: string;
  unitLabel?: string;
  badges?: ProductBadges;
  bulkSlabs?: BulkSlab[];
  storeAttributes?: StoreAttributes;
  specs: { label: string; value: string }[];
  reviews: ProductReview[];
}

export interface SerializedProduct extends Omit<Product, 'image'> {
  imagePresetKey: ImagePresetKey;
  customImageDataUrl?: string;
}

export interface StoreLegalConfig {
  legalBusinessName: string;
  tradeName: string;
  gstin: string;
  cinNumber: string;
  registeredAddress: string;
  supportEmail: string;
  supportPhone: string;
  grievanceOfficer: string;
  returnWindowDays: number;
  privacyPolicy: string;
  termsOfService: string;
  refundPolicy: string;
  shippingPolicy: string;
  lastUpdated: string;
}

export const DEFAULT_LEGAL_CONFIG: StoreLegalConfig = {
  legalBusinessName: 'True Colors Stationery, Print & Gifts Pvt. Ltd.',
  tradeName: 'True Colors',
  gstin: '23AABCT4821K1Z5',
  cinNumber: 'U52599MP2024PTC184210',
  registeredAddress:
    '25, PM Awas Market, Mahalgaon, Opp. Yashodha Residency, Ohadpur, City Center, Gwalior, Madhya Pradesh 474011',
  supportEmail: 'care@truecolors.in',
  supportPhone: '+91 83490 07737',
  grievanceOfficer: 'Raghavendra Sharma (Compliance & Customer Care Officer, Gwalior)',
  returnWindowDays: 7,
  privacyPolicy:
    'We collect only the contact, shipping, and order customization information needed to print, pack, and deliver your orders from our Gwalior studio. Custom artwork uploaded for printing is used strictly to fulfill your order and is never shared with third-party marketers. Under applicable Indian data protection standards, you may request correction or deletion of your contact details at any time.',
  termsOfService:
    'By placing an order on True Colors, you confirm that you hold rights or permission for any text, logo, or artwork submitted for custom printing. Prices listed include applicable Indian GST unless otherwise stated on commercial bulk invoices. Orders are subject to stock availability and print-quality inspection prior to dispatch.',
  refundPolicy:
    'Standard non-customized stationery and Ready-to-Gift hampers are eligible for return or replacement within the stated return window if unused and in original packaging. Custom-printed apparel, engraved pens, and personalized gifts are made to order and receive free replacement or full refund in the event of print defects, spelling errors on our part, or transit damage.',
  shippingPolicy:
    'In-stock stationery and Ready-to-Gift boxes offer same-day dispatch across Gwalior and 24-hour pan-India dispatch. Custom Print Studio and personalized gift orders are crafted and dispatched within 48 to 72 hours. Express shipping is complimentary on orders above ₹999; orders below ₹999 carry a flat ₹79 courier charge. Cash on Delivery (COD) and UPI/Card payments are supported across serviceable Indian PIN codes.',
  lastUpdated: 'November 2026',
};

export interface PromoBanner {
  id: string;
  badgeText: string;
  headline: string;
  subtext: string;
  ctaLabel: string;
  targetStore: Department;
  accentBg: string;
  imageDataUrl?: string;
  active: boolean;
}

export interface UpiPaymentConfig {
  mode: 'dynamic' | 'static';
  upiId: string;
  payeeName: string;
  staticQrDataUrl?: string;
  instructions: string;
}

export interface StorefrontDesignConfig {
  shopOpen: boolean;
  closedNotice: string;
  pauseCheckoutWhenClosed: boolean;
  heroLocationLine: string;
  heroHeadline: string;
  heroSubtext: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  giftsCtaLabel: string;
  bulkOfferPercent: number;
  bulkOfferStripTitle: string;
  bulkOfferStripCta: string;
  deliveryDaysLabel: string;
  deliveryDaysSubtext: string;
  freeShippingAbove: number;
  shopkeeperPhone?: string;
  shopkeeperWhatsApp?: string;
  upi: UpiPaymentConfig;
}

export const DEFAULT_DESIGN_CONFIG: StorefrontDesignConfig = {
  shopOpen: true,
  closedNotice:
    'Shop is closed right now. You can browse items and we will confirm orders once we open.',
  pauseCheckoutWhenClosed: false,
  heroLocationLine: '25, PM Awas Market, Mahalgaon, City Center, Gwalior · Pan-India Delivery',
  heroHeadline: 'Stationery, Custom Printing & Gifts from Gwalior',
  heroSubtext:
    'Welcome to True Colors Shop. Shop everyday stationery and notebooks, print custom tees, mugs, and visiting cards, or pick curated gift boxes — all with one login and direct shop pricing.',
  primaryCtaLabel: 'Shop Stationery',
  secondaryCtaLabel: 'Print Studio',
  giftsCtaLabel: 'Browse Gifts',
  bulkOfferPercent: 15,
  bulkOfferStripTitle:
    'Everyday Stationery, Custom Print Studio & Curated Gift Boxes — direct from our Gwalior shop with GST billing.',
  bulkOfferStripCta: 'Explore Stationery',
  deliveryDaysLabel: 'Same Day',
  deliveryDaysSubtext: 'Gwalior delivery (Mon–Sat)',
  freeShippingAbove: 999,
  shopkeeperPhone: '+91 83490 07737',
  shopkeeperWhatsApp: '+91 83490 07737',
  upi: {
    mode: 'dynamic',
    upiId: 'truecolorsgwalior@okaxis',
    payeeName: 'True Colors Gwalior',
    instructions:
      'Scan with Google Pay, PhonePe, Paytm, or BHIM to pay directly with 0% gateway fee, then enter your 12-digit UTR number so we can confirm your order.',
  },
};

export type HoardingPlacement = 'big-banner' | 'in-grid';

export type HoardingCampaignType =
  | 'flash-sale'
  | 'new-arrival'
  | 'festive-drop'
  | 'bulk-offer';

export type HoardingFilterTarget =
  | 'all'
  | 'best-seller'
  | 'recommended'
  | 'new-arrival'
  | 'bulk'
  | 'gifts-ready'
  | 'gifts-custom';

export interface StoreHoarding {
  id: string;
  store: Department;
  placement: HoardingPlacement;
  campaignType?: HoardingCampaignType;
  eyebrow: string;
  headline: string;
  subtext: string;
  ctaLabel: string;
  filterTarget: HoardingFilterTarget;
  countdownHours: number;
  promoCode?: string;
  accentBg: string;
  active: boolean;
}

export interface PromoConfig {
  tickerItems: string[];
  banners: PromoBanner[];
  storeHoardings: StoreHoarding[];
}

export const DEFAULT_PROMO_CONFIG: PromoConfig = {
  tickerItems: [
    'TRUE COLORS GWALIOR · EVERYDAY STATIONERY, CUSTOM PRINT STUDIO & CURATED GIFTS',
    'SAME-DAY LOCAL DELIVERY IN GWALIOR · PAN-INDIA EXPRESS SHIPPING OVER ₹999',
    'CUSTOM PRINT STUDIO · ZERO SETUP FEE ON TEES, MUGS & VISITING CARDS',
    'GST TAX INVOICE ON EVERY ORDER · DIRECT 0% FEE UPI & CASH ON DELIVERY',
    'READY-TO-GIFT HAMPERS & PERSONALIZED KEEPSAKES · FREE GIFT NOTE INCLUDED',
  ],
  banners: [
    {
      id: 'banner-bulk-paper',
      badgeText: 'STATIONERY STORE · STUDIO ESSENTIALS',
      headline: 'Notebooks, Pens, Desk Gear & Everyday A4 Paper',
      subtext:
        'Crisp 120gsm journals, smooth fountain pens, desk organizers, and copier reams — direct from our Gwalior store with GST bills.',
      ctaLabel: 'Browse Stationery',
      targetStore: 'stationery',
      accentBg: '#172554',
      active: true,
    },
    {
      id: 'banner-print-fest',
      badgeText: 'PRINT STUDIO · NO MINIMUM ORDER',
      headline: 'Custom Tees, Mugs & Visiting Cards — Preview First',
      subtext:
        'Add your text or logo and check how it looks before we print at our City Centre shop.',
      ctaLabel: 'Open Print Studio',
      targetStore: 'printing',
      accentBg: '#0F766E',
      active: true,
    },
    {
      id: 'banner-gifts-sale',
      badgeText: 'GIFTING DEALS · CURATED HAMPERS',
      headline: 'Ready Gift Boxes & Custom Name Journals',
      subtext:
        'Pick a ready hamper or add a personal note on page one — packed neatly with ribbon.',
      ctaLabel: 'See Gift Boxes',
      targetStore: 'gifts',
      accentBg: '#701A75',
      active: true,
    },
  ],
  storeHoardings: [
    // STATIONERY HOARDINGS (Big Rotating + Small In-Grid)
    {
      id: 'hoard-stn-big-1',
      store: 'stationery',
      placement: 'big-banner',
      campaignType: 'flash-sale',
      eyebrow: 'Stationery Essentials · Gwalior Store',
      headline: 'Archival Notebooks, Pens & Bright A4 Paper Packs',
      subtext:
        'Everything for school, college, and office desks with GST tax invoices and same-day Gwalior dispatch.',
      ctaLabel: 'Browse Paper & Packs',
      filterTarget: 'bulk',
      countdownHours: 2,
      accentBg: '#1E40AF',
      active: true,
    },
    {
      id: 'hoard-stn-big-2',
      store: 'stationery',
      placement: 'big-banner',
      campaignType: 'festive-drop',
      eyebrow: 'Studio Best Sellers · Limited Run',
      headline: 'Archival 120gsm Notebooks & Brass Fountain Pens',
      subtext:
        'Zero bleed-through paper crafted for exam prep, architecture sketches, and daily executive journaling.',
      ctaLabel: 'Shop Best Sellers',
      filterTarget: 'best-seller',
      countdownHours: 4,
      accentBg: '#172554',
      active: true,
    },
    {
      id: 'hoard-stn-grid-1',
      store: 'stationery',
      placement: 'in-grid',
      campaignType: 'bulk-offer',
      eyebrow: 'Multi-Pack Savings · Stationery',
      headline: 'Ordering Multiple Notebooks or Reams? Save More Automatically',
      subtext:
        'Pick a single unit or multi-pack right on the product page with transparent per-unit pricing.',
      ctaLabel: 'See Multi-Pack Offers',
      filterTarget: 'bulk',
      countdownHours: 2,
      accentBg: '#1E40AF',
      active: true,
    },
    {
      id: 'hoard-stn-grid-2',
      store: 'stationery',
      placement: 'in-grid',
      campaignType: 'new-arrival',
      eyebrow: 'Fresh Studio Arrivals',
      headline: 'New Desk Organizers & Student Exam Bundles Ready Today',
      subtext: 'Free express shipping unlocked automatically above ₹999 across India.',
      ctaLabel: 'View New Arrivals',
      filterTarget: 'new-arrival',
      countdownHours: 1,
      accentBg: '#172554',
      active: true,
    },

    // PRINT STUDIO HOARDINGS (Big Rotating + Small In-Grid)
    {
      id: 'hoard-prt-big-1',
      store: 'printing',
      placement: 'big-banner',
      campaignType: 'flash-sale',
      eyebrow: 'Live Print Flash Sale · Zero Setup Fee',
      headline: 'Custom Tees, Mugs & Visiting Cards — Ready in 48 Hours',
      subtext:
        'Upload your college logo or brand mark and preview real typography on every product before you confirm.',
      ctaLabel: 'Shop Print Best Sellers',
      filterTarget: 'best-seller',
      countdownHours: 3,
      promoCode: 'PRINTZERO',
      accentBg: '#0F766E',
      active: true,
    },
    {
      id: 'hoard-prt-big-2',
      store: 'printing',
      placement: 'big-banner',
      campaignType: 'bulk-offer',
      eyebrow: 'Team & College Fest Offer',
      headline: 'Order 10+ Custom Printed Apparel & Save Up to 20%',
      subtext:
        'Direct Gwalior press rates on 240gsm cotton tees, canvas totes, and matte corporate kits.',
      ctaLabel: 'Explore Recommended',
      filterTarget: 'recommended',
      countdownHours: 6,
      accentBg: '#115E59',
      active: true,
    },
    {
      id: 'hoard-prt-grid-1',
      store: 'printing',
      placement: 'in-grid',
      campaignType: 'flash-sale',
      eyebrow: 'Next 1 Hour Print Bonus',
      headline: 'Free Digital Print Proof & Color Check on All Custom Orders',
      subtext: 'Zero minimum order quantity — print 1 keepsake or 500 event pieces.',
      ctaLabel: 'See Top Print Picks',
      filterTarget: 'recommended',
      countdownHours: 1,
      accentBg: '#0F766E',
      active: true,
    },
    {
      id: 'hoard-prt-grid-2',
      store: 'printing',
      placement: 'in-grid',
      campaignType: 'new-arrival',
      eyebrow: 'Just Added to Press',
      headline: 'New Matte Ceramic Mugs & 450gsm Letterpress Visiting Cards',
      subtext: 'Crisp high-density inks inspected manually at our City Centre, Gwalior studio.',
      ctaLabel: 'Browse New Arrivals',
      filterTarget: 'new-arrival',
      countdownHours: 0,
      accentBg: '#115E59',
      active: true,
    },

    // GIFTS STORE HOARDINGS (High-Impact Top Campaigns + Small In-Grid)
    {
      id: 'hoard-gft-big-1',
      store: 'gifts',
      placement: 'big-banner',
      campaignType: 'flash-sale',
      eyebrow: 'Flash Sale · Flat 15% Off Gift Boxes',
      headline: 'Curated Ready-to-Gift Hampers + Free 300gsm Gift Note',
      subtext:
        'Ribbon-wrapped presentation boxes packed without price tags — ready for birthdays, weddings & corporate gifting.',
      ctaLabel: 'Shop Flash Sale Hampers',
      filterTarget: 'gifts-ready',
      countdownHours: 2,
      promoCode: 'GIFT15',
      accentBg: '#701A75',
      active: true,
    },
    {
      id: 'hoard-gft-big-new',
      store: 'gifts',
      placement: 'big-banner',
      campaignType: 'new-arrival',
      eyebrow: 'New Arrival Alert · Limited Gwalior Drop',
      headline: 'Just Landed: Heritage Keepsake Boxes & Monogrammed Desk Sets',
      subtext:
        'Freshly curated celebration hampers with satin-lined packaging, brass accents, and same-day dispatch across Gwalior.',
      ctaLabel: 'Explore New Arrivals',
      filterTarget: 'new-arrival',
      countdownHours: 0,
      promoCode: 'NEWGIFT',
      accentBg: '#4A044E',
      active: true,
    },
    {
      id: 'hoard-gft-big-2',
      store: 'gifts',
      placement: 'big-banner',
      campaignType: 'festive-drop',
      eyebrow: 'Personal Touch Spotlight · Custom Engraved',
      headline: 'Custom Engraved Pens & Page-1 Dedicated Linen Journals',
      subtext:
        'Add their initials or heartfelt message and preview your gift live before our studio crafts it.',
      ctaLabel: 'Shop Custom Engraved',
      filterTarget: 'gifts-custom',
      countdownHours: 5,
      accentBg: '#581C87',
      active: true,
    },
    {
      id: 'hoard-gft-grid-1',
      store: 'gifts',
      placement: 'in-grid',
      campaignType: 'flash-sale',
      eyebrow: 'Same-Day Gwalior Gifting',
      headline: 'Need a Last-Minute Gift? Ready-to-Gift Boxes Dispatch Today',
      subtext: 'Complimentary cotton gift note card printed with your personal message.',
      ctaLabel: 'Filter Ready-to-Gift',
      filterTarget: 'gifts-ready',
      countdownHours: 2,
      accentBg: '#701A75',
      active: true,
    },
    {
      id: 'hoard-gft-grid-2',
      store: 'gifts',
      placement: 'in-grid',
      campaignType: 'bulk-offer',
      eyebrow: 'Festive & Corporate Bulk Gifts',
      headline: 'Save Up to 18% on 5+ Custom Engraved Keepsakes & Hampers',
      subtext: 'Full GST billing and custom logo sleeves available for team gifting.',
      ctaLabel: 'Explore Custom Gifts',
      filterTarget: 'gifts-custom',
      countdownHours: 3,
      accentBg: '#581C87',
      active: true,
    },
  ],
};

export interface StoreThemeMeta {
  key: Department;
  route: string;
  name: string;
  shortName: string;
  tagline: string;
  subtitle: string;
  heroBg: string;
  accentHex: string;
  accentSoftBg: string;
  cardAccentBorder: string;
  ctaBg: string;
  ctaHoverBg: string;
  searchPlaceholder: string;
}

export const STORE_THEMES: Record<Department, StoreThemeMeta> = {
  stationery: {
    key: 'stationery',
    route: '/stationery',
    name: 'True Colors · Stationery Store',
    shortName: 'Stationery Store',
    tagline: 'Notebooks, Pens, Desk Gear & Paper Packs',
    subtitle:
      'Independent Stationery Store — 120gsm journals, fountain pens, desk organizers, and bright A4 paper packs for students, professionals, and offices.',
    heroBg: 'bg-[#172554]',
    accentHex: '#1E40AF',
    accentSoftBg: 'bg-[#DBEAFE]',
    cardAccentBorder: 'border-t-4 border-t-[#1E40AF]',
    ctaBg: 'bg-[#172554]',
    ctaHoverBg: 'hover:bg-[#1E40AF]',
    searchPlaceholder: 'Search notebooks, A4 paper, pens, desk organizers...',
  },
  printing: {
    key: 'printing',
    route: '/print',
    name: 'True Colors · Print Studio',
    shortName: 'Print Studio',
    tagline: 'Custom Apparel, Mugs, Totes & Visiting Cards',
    subtitle:
      'Independent Print Studio — upload artwork or type live typography onto heavyweight tees, ceramic mugs, canvas totes, and business cards with live print previews.',
    heroBg: 'bg-[#0F766E]',
    accentHex: '#0F766E',
    accentSoftBg: 'bg-[#CCFBF1]',
    cardAccentBorder: 'border-t-4 border-t-[#0F766E]',
    ctaBg: 'bg-[#0F766E]',
    ctaHoverBg: 'hover:bg-[#115E59]',
    searchPlaceholder: 'Search custom t-shirts, mugs, canvas totes, business cards...',
  },
  gifts: {
    key: 'gifts',
    route: '/gifts',
    name: 'True Colors · Gifts & Hampers',
    shortName: 'Gifts Store',
    tagline: 'Ready-to-Gift Boxes & Personalized Keepsakes',
    subtitle:
      'Independent Gifts Store — choose pre-packed luxury hampers for instant gifting or personalize Page-1 journals, engraved pens, and keepsake mugs with complimentary gift notes.',
    heroBg: 'bg-[#701A75]',
    accentHex: '#701A75',
    accentSoftBg: 'bg-[#FCE7F3]',
    cardAccentBorder: 'border-t-4 border-t-[#701A75]',
    ctaBg: 'bg-[#701A75]',
    ctaHoverBg: 'hover:bg-[#86198F]',
    searchPlaceholder: 'Search ready-to-gift hampers, journals, anniversary gifts...',
  },
};

export interface CartItem {
  cartItemId: string;
  product: Product;
  variant: string;
  quantity: number;
  customization?: CustomizationConfig;
}

export const ORDER_STAGES: {
  step: 1 | 2 | 3 | 4;
  shortLabel: string;
  statusLabel: string;
}[] = [
  { step: 1, shortLabel: 'Design Approval', statusLabel: 'Design Approval — Reviewing Order & Print Specs' },
  { step: 2, shortLabel: 'Printing', statusLabel: 'Printing — Active at True Colors Studio, Gwalior' },
  { step: 3, shortLabel: 'Quality Check', statusLabel: 'Quality Check — Inspecting & Packing Hamper' },
  { step: 4, shortLabel: 'Out for Delivery', statusLabel: 'Out for Delivery — Express Indian Courier' },
];

export type OrderPaymentStatus =
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'cod_due';

export interface OrderRecord {
  orderId: string;
  storeKey?: Department;
  placedAt: string;
  estimatedDelivery: string;
  statusStep: 1 | 2 | 3 | 4;
  statusLabel: string;
  paymentMethod: 'upi' | 'upi-card' | 'cod';
  paymentStatus?: OrderPaymentStatus;
  upiUtr?: string;
  upiProofImage?: string;
  paymentVerifiedAt?: string;
  paymentNote?: string;
  confirmedAt?: string;
  deliveryPromiseNote?: string;
  cancelled?: boolean;
  cancelledAt?: string;
  cancellationReason?: string;
  giftWrap: boolean;
  giftNote?: string;
  gstBreakdown?: {
    taxableValue: number;
    gstAmount: number;
    gstRate: number;
  };
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  originalTotal?: number;
  shopkeeperDiscountAmount?: number;
  shopkeeperDiscountPercent?: number;
  shopkeeperDiscountNote?: string;
  priceAdjustedAt?: string;
  customer: {
    fullName: string;
    phone: string;
    address: string;
    city: string;
    pinCode: string;
  };
  items: {
    productId?: string;
    name: string;
    variant: string;
    quantity: number;
    unitPrice: number;
    customSummary?: string;
  }[];
}

export const HERO_IMAGE = heroStationeryImg;

export const PRINT_COLOR_OPTIONS: PrintColorOption[] = [
  { id: 'prussian', label: 'Prussian Ink', hex: '#101828' },
  { id: 'cobalt', label: 'Cobalt Blue', hex: '#1D4ED8' },
  { id: 'ochre', label: 'Burnished Gold', hex: '#B45309' },
  { id: 'crimson', label: 'Archival Crimson', hex: '#991B1B' },
  { id: 'chalk', label: 'Chalk White', hex: '#FFFFFF' },
];

export const FONT_STYLE_OPTIONS: { id: FontStyleId; label: string; previewClass: string }[] = [
  { id: 'serif', label: 'Editorial Serif', previewClass: 'font-display font-semibold tracking-tight' },
  { id: 'sans', label: 'Modern Sans', previewClass: 'font-sans font-semibold tracking-normal' },
  { id: 'mono', label: 'Classic Mono', previewClass: 'font-mono font-medium tracking-wider uppercase' },
  { id: 'italic', label: 'Signature Italic', previewClass: 'font-display italic font-medium tracking-normal' },
];

export const DEPARTMENTS = [
  {
    id: 'stationery' as const,
    filter: 'stationery' as CatalogFilter,
    index: '01',
    title: 'Stationery',
    subtitle: 'Archival notebooks, precision fountain pens, cotton paper, and modular desk architecture.',
    itemCount: 'Desk & Writing',
    image: notebooksImg,
    ctaLabel: 'Browse Stationery',
  },
  {
    id: 'printing' as const,
    filter: 'printing' as CatalogFilter,
    index: '02',
    title: 'Print Studio',
    subtitle: 'Custom screen & digital printing on heavyweight tees, canvas totes, mugs, and 600gsm cotton cards.',
    itemCount: 'Custom On-Demand',
    image: printApparelImg,
    ctaLabel: 'Open Print Studio',
  },
  {
    id: 'gifts' as const,
    filter: 'gifts-ready' as CatalogFilter,
    index: '03',
    title: 'Gifts & Personalization',
    subtitle: 'Choose curated Ready-to-Gift presentation boxes or write your own custom message on books, tees & mugs.',
    itemCount: 'Ready-to-Gift · Custom',
    image: readyGiftsImg,
    ctaLabel: 'Explore Ready-to-Gift',
    secondaryFilter: 'gifts-custom' as CatalogFilter,
    secondaryCtaLabel: 'Customize a Gift',
  },
];

export const PRODUCTS: Product[] = [
  // ================= STATIONERY =================
  {
    id: 'archival-linen-notebook-set',
    sku: 'TC-ST-101',
    name: 'Archival Linen Hardcover Notebook Set',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Notebooks & Journals',
    price: 1299,
    originalPrice: 1599,
    rating: 4.9,
    reviewCount: 214,
    image: notebooksImg,
    imagePresetKey: 'notebooks',
    shortDescription: 'Trio of lay-flat Smyth-sewn A5 linen journals with 120gsm fountain-pen-friendly cream paper.',
    description:
      'Bound in Belgian bookcloth linen across Prussian Navy, Slate Grey, and Alabaster White. Each 192-page notebook opens completely flat and prevents ink bleed-through even with broad fountain pen nibs.',
    variants: {
      label: 'Paper Ruling',
      options: ['5mm Dot Grid', '7mm Ruled', 'Blank Unruled', 'Mixed Trio'],
    },
    customizable: true,
    printSurface: 'notebook',
    placements: ['Front Cover Foil', 'Opening Page Dedication', 'Bottom Right Monogram'],
    defaultCustomText: 'A. MEHTA',
    customizationFee: 150,
    dispatchTime: 'Ships in 24 hrs',
    inStock: true,
    stockCount: 38,
    tag: 'Bestseller',
    specs: [
      { label: 'Format', value: 'A5 (148 × 210 mm)' },
      { label: 'Paper Stock', value: '120gsm Acid-Free Archival' },
      { label: 'Binding', value: 'Smyth-Sewn Lay-Flat Linen' },
      { label: 'Pages', value: '192 numbered pages × 3' },
    ],
    reviews: [
      {
        id: 'r1',
        author: 'Rohan Kulkarni',
        role: 'Principal Architect, Studio K',
        rating: 5,
        date: '14 Oct 2026',
        comment: 'Zero ghosting with Pilot Iroshizuku ink. The linen spine feels substantial and stays open on a drafting desk.',
      },
      {
        id: 'r2',
        author: 'Meera Nair',
        role: 'Product Director, Bengaluru',
        rating: 5,
        date: '29 Sep 2026',
        comment: 'Ordered three sets with gold cover monograms for our design leads. Crisp foil stamping and fast packaging.',
      },
    ],
  },
  {
    id: 'australis-engraved-fountain-pen',
    sku: 'TC-ST-102',
    name: 'Australis Precision Fountain Pen',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Writing Instruments',
    price: 2450,
    originalPrice: 2890,
    rating: 4.9,
    reviewCount: 168,
    image: fountainPenImg,
    imagePresetKey: 'pen',
    shortDescription: 'Weighted brushed steel and matte Prussian blue barrel with German stainless steel iridium nib.',
    description:
      'Engineered for long writing sessions without fatigue. Features a finely knurled grip section, threaded airtight cap to keep ink flowing effortlessly, and includes a piston converter plus two ink cartridges.',
    variants: {
      label: 'Nib Size',
      options: ['Extra Fine (0.35mm)', 'Fine (0.5mm)', 'Medium (0.7mm)'],
    },
    customizable: true,
    printSurface: 'pen',
    placements: ['Cap Laser Engraving', 'Barrel Initials'],
    defaultCustomText: 'D. SHARMA',
    customizationFee: 200,
    dispatchTime: 'Ships in 24 hrs',
    inStock: true,
    stockCount: 14,
    tag: 'Limited Run',
    specs: [
      { label: 'Body Material', value: 'Brushed 316L Steel & Anodized Brass' },
      { label: 'Weight', value: '34g balanced (22g uncapped)' },
      { label: 'Ink System', value: 'Standard Converter + Cartridges' },
      { label: 'Presentation', value: 'Rigid presentation box included' },
    ],
    reviews: [
      {
        id: 'r3',
        author: 'Siddharth Verma',
        role: 'Advocate, New Delhi',
        rating: 5,
        date: '02 Nov 2026',
        comment: 'Glides smoothly right out of the box. The laser engraving on the cap is subtle and refined.',
      },
    ],
  },
  {
    id: 'slate-oak-desk-organizer',
    sku: 'TC-ST-103',
    name: 'Slate & Oak Modular Desk Organizer',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Desk Organization',
    price: 1890,
    rating: 4.8,
    reviewCount: 97,
    image: deskOrganizerImg,
    imagePresetKey: 'desk',
    shortDescription: 'Powder-coated slate aluminum tray paired with solid white oak caddy, brass ruler, and pocket pad.',
    description:
      'Designed to clear visual clutter from studio and home-office desks. Houses daily pens, sticky notes, a 15cm solid brass ruler, and your pocket notebook in one architectural footprint.',
    variants: {
      label: 'Finish',
      options: ['Slate & Light Oak', 'Matte Ink & Walnut'],
    },
    customizable: false,
    dispatchTime: 'Ships in 24 hrs',
    inStock: true,
    stockCount: 22,
    specs: [
      { label: 'Dimensions', value: '240 × 150 × 85 mm' },
      { label: 'Materials', value: 'Bent 2mm Aluminum & Solid Oak' },
      { label: 'Included', value: '15cm Brass Ruler + 2 Fineliners + Memo Pad' },
      { label: 'Base', value: 'Non-slip cork underside' },
    ],
    reviews: [
      {
        id: 'r4',
        author: 'Ananya Deshmukh',
        role: 'Editorial Designer, Pune',
        rating: 5,
        date: '19 Oct 2026',
        comment: 'Heavy, well-finished, and holds everything I actually reach for during workdays.',
      },
    ],
  },
  {
    id: 'cotton-correspondence-suite',
    sku: 'TC-ST-104',
    name: 'Cotton Correspondence Cards & Envelopes',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Paper & Cards',
    price: 749,
    rating: 4.8,
    reviewCount: 83,
    image: heroStationeryImg,
    imagePresetKey: 'hero',
    shortDescription: 'Box of 30 heavy 300gsm 100% cotton flat correspondence cards with matching pointed-flap envelopes.',
    description:
      'Milled from archival cotton rag with subtle deckled texture that absorbs ink cleanly without feathering. Ideal for handwritten thank-you notes, invitations, and executive correspondence.',
    variants: {
      label: 'Pack Size',
      options: ['Box of 30 Cards', 'Box of 60 Cards'],
    },
    customizable: true,
    printSurface: 'cards',
    placements: ['Top Header Blind Deboss', 'Centered Monogram'],
    defaultCustomText: 'FROM THE DESK OF ARJUN',
    customizationFee: 250,
    dispatchTime: 'Ships in 48 hrs',
    inStock: true,
    stockCount: 45,
    specs: [
      { label: 'Paper Weight', value: '300gsm 100% Cotton' },
      { label: 'Card Size', value: 'A6 (105 × 148 mm)' },
      { label: 'Envelopes', value: 'Matching 135gsm pointed flap' },
      { label: 'Origin', value: 'Archival mill-dyed stock' },
    ],
    reviews: [
      {
        id: 'r5',
        author: 'Kavita Rao',
        role: 'Curator, Mumbai',
        rating: 5,
        date: '11 Oct 2026',
        comment: 'Substantial card thickness and gorgeous envelope linings. Writing notes feels special again.',
      },
    ],
  },

  // ================= PRINT STUDIO =================
  {
    id: 'custom-heavyweight-cotton-tee',
    sku: 'TC-PR-201',
    name: 'Heavyweight Custom Printed T-Shirt',
    department: 'printing',
    departmentLabel: 'Print Studio',
    subcategory: 'Custom Apparel',
    price: 899,
    originalPrice: 1099,
    rating: 4.9,
    reviewCount: 312,
    image: printApparelImg,
    imagePresetKey: 'apparel',
    shortDescription: '240gsm combed organic cotton tee printed to order with your custom text, quote, or uploaded artwork.',
    description:
      'Pre-shrunk architectural boxy-regular fit crafted from dense 240gsm ringspun cotton. Printed using high-opacity water-based DTG & screen inks that stay razor sharp across 50+ washes.',
    variants: {
      label: 'Size',
      options: ['Small (S)', 'Medium (M)', 'Large (L)', 'Extra Large (XL)', 'XXL'],
    },
    customizable: true,
    printSurface: 'shirt',
    placements: ['Center Chest', 'Left Pocket Emblem', 'Full Back Print'],
    defaultCustomText: 'DESIGNED TO LAST',
    customizationFee: 0,
    dispatchTime: 'Printed & shipped in 48 hrs',
    inStock: true,
    stockCount: 64,
    tag: 'Custom Print Included',
    specs: [
      { label: 'Fabric', value: '240gsm 100% Combed Organic Cotton' },
      { label: 'Print Method', value: 'HD Direct-to-Garment (Water-Based Ink)' },
      { label: 'Fit', value: 'Relaxed Structured Unisex Fit' },
      { label: 'Care', value: 'Cold machine wash inside-out' },
    ],
    reviews: [
      {
        id: 'r6',
        author: 'Vikramjit Singh',
        role: 'Founder, Northline Studio',
        rating: 5,
        date: '05 Nov 2026',
        comment: 'Printed 18 custom team tees with our linework logo. The fabric weight rivals boutique streetwear brands.',
      },
    ],
  },
  {
    id: 'custom-canvas-tote-bag',
    sku: 'TC-PR-202',
    name: 'Custom Screen-Printed Canvas Tote',
    department: 'printing',
    departmentLabel: 'Print Studio',
    subcategory: 'Bags & Merch',
    price: 549,
    rating: 4.8,
    reviewCount: 146,
    image: printApparelImg,
    imagePresetKey: 'apparel',
    shortDescription: 'Heavy 340gsm unbleached cotton duck canvas tote with reinforced shoulder straps and custom front print.',
    description:
      'Spacious enough for a 16-inch laptop, hardcover notebooks, and daily essentials. Personalize with your studio name, favorite line of poetry, or upload your own vector illustration.',
    variants: {
      label: 'Canvas Tone',
      options: ['Natural Ecru', 'Prussian Navy', 'Charcoal Slate'],
    },
    customizable: true,
    printSurface: 'tote',
    placements: ['Center Front Print', 'Upper Typography Strip'],
    defaultCustomText: 'STUDIO CARRY',
    customizationFee: 0,
    dispatchTime: 'Printed & shipped in 48 hrs',
    inStock: true,
    stockCount: 52,
    specs: [
      { label: 'Dimensions', value: '380 × 420 × 100 mm gusset' },
      { label: 'Weight', value: '340gsm Heavy Cotton Duck' },
      { label: 'Straps', value: 'Cross-stitched 28cm shoulder handles' },
      { label: 'Interior', value: 'Hanging zip pocket for keys & phone' },
    ],
    reviews: [
      {
        id: 'r7',
        author: 'Nisha Thomas',
        role: 'Illustrator, Kochi',
        rating: 5,
        date: '22 Oct 2026',
        comment: 'Uploaded my line drawing and it came out crisp with zero smudging. Holds my laptop comfortably.',
      },
    ],
  },
  {
    id: 'custom-architectural-ceramic-mug',
    sku: 'TC-PR-203',
    name: 'Architectural Ceramic Mug — Custom Print',
    department: 'printing',
    departmentLabel: 'Print Studio',
    subcategory: 'Drinkware Printing',
    price: 649,
    originalPrice: 799,
    rating: 4.9,
    reviewCount: 229,
    image: ceramicMugImg,
    imagePresetKey: 'mug',
    shortDescription: '350ml matte stoneware coffee mug with cobalt glazed rim and kiln-fired permanent custom imprint.',
    description:
      'Featuring a clean architectural handle and smooth matte satin exterior. Your custom message, initials, or artwork is kiln-cured into the glaze so it remains dishwasher and microwave safe.',
    variants: {
      label: 'Rim Accent',
      options: ['Cobalt Rim', 'Prussian Ink Rim', 'All-Alabaster Matte'],
    },
    customizable: true,
    printSurface: 'mug',
    placements: ['Front Face Center', 'Wrap-Around Band'],
    defaultCustomText: 'MORNING STUDIO',
    customizationFee: 0,
    dispatchTime: 'Printed & shipped in 48 hrs',
    inStock: true,
    stockCount: 41,
    tag: 'Dishwasher Safe',
    specs: [
      { label: 'Capacity', value: '350 ml (12 oz)' },
      { label: 'Material', value: 'High-Fire Matte Stoneware' },
      { label: 'Print Finish', value: 'Kiln-Cured Permanent Transfer' },
      { label: 'Care', value: 'Microwave & top-rack dishwasher safe' },
    ],
    reviews: [
      {
        id: 'r8',
        author: 'Devika Menon',
        role: 'Brand Strategist, Hyderabad',
        rating: 5,
        date: '09 Nov 2026',
        comment: 'The cobalt rim looks genuinely high-end—nothing like generic shiny promo mugs.',
      },
    ],
  },
  {
    id: 'letterpress-business-card-suite',
    sku: 'TC-PR-204',
    name: '600gsm Letterpress Business Cards & Folders',
    department: 'printing',
    departmentLabel: 'Print Studio',
    subcategory: 'Commercial Printing',
    price: 1699,
    rating: 5.0,
    reviewCount: 118,
    image: businessCardsImg,
    imagePresetKey: 'cards',
    shortDescription: 'Pack of 100 ultra-thick 600gsm cotton business cards with deep debossed letterpress print.',
    description:
      'Make a tactile first impression. Printed on double-thick 600gsm cotton board with optional matching presentation folders in Alabaster White or Deep Prussian Blue.',
    variants: {
      label: 'Package',
      options: ['100 Letterpress Cards', '250 Letterpress Cards', '100 Cards + 10 Folders'],
    },
    customizable: true,
    printSurface: 'cards',
    placements: ['Single-Sided Letterpress', 'Double-Sided + Edge Paint'],
    defaultCustomText: 'STUDIO ARCTURUS',
    customizationFee: 0,
    dispatchTime: 'Printed & shipped in 72 hrs',
    inStock: true,
    stockCount: 30,
    specs: [
      { label: 'Card Stock', value: '600gsm Double-Thick Cotton' },
      { label: 'Size', value: '89 × 51 mm standard' },
      { label: 'Technique', value: 'Deep Impression Letterpress / Foil' },
      { label: 'Proofing', value: 'Instant digital layout check' },
    ],
    reviews: [
      {
        id: 'r9',
        author: 'Arjun Malhotra',
        role: 'Partner, Malhotra Legal',
        rating: 5,
        date: '16 Oct 2026',
        comment: 'Every client notices the card weight immediately. Crisp registration and clean blind deboss.',
      },
    ],
  },

  // ================= GIFTS: READY-TO-GIFT =================
  {
    id: 'executive-ready-gift-box',
    sku: 'TC-GR-301',
    name: 'The Executive Desk Ready-to-Gift Box',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Ready-to-Gift Box',
    giftType: 'ready',
    price: 2999,
    originalPrice: 3599,
    rating: 4.9,
    reviewCount: 276,
    image: readyGiftsImg,
    imagePresetKey: 'gifts',
    shortDescription: 'Curated magnetic navy presentation box with linen journal, brushed steel pen, ceramic mug & ribbon card.',
    description:
      'Arrives completely assembled and ready to hand over—no wrapping required. Nestled in custom-cut midnight navy inserts with a satin ribbon greeting card ready for your personal signature.',
    variants: {
      label: 'Occasion Card',
      options: ['A Thoughtful Gift For You', 'Congratulations & Best Wishes', 'Happy Birthday', 'Thank You'],
    },
    customizable: false,
    dispatchTime: 'Ready to ship today',
    inStock: true,
    stockCount: 19,
    tag: 'Ready to Gift',
    specs: [
      { label: 'Inside Box', value: 'Linen A5 Journal, Steel Pen, Matte Mug, Card' },
      { label: 'Packaging', value: 'Rigid Magnetic Navy Keepsake Box' },
      { label: 'Ribbon & Tissue', value: 'Pre-tied satin ribbon + protective outer mailer' },
      { label: 'Invoice', value: 'Price-free gift receipt included' },
    ],
    reviews: [
      {
        id: 'r10',
        author: 'Priya Subramanian',
        role: 'VP People, Chennai',
        rating: 5,
        date: '11 Nov 2026',
        comment: 'Sent 25 boxes for our leadership offsite. Every single box arrived spotless and felt truly memorable.',
      },
    ],
  },
  {
    id: 'studio-writers-presentation-set',
    sku: 'TC-GR-302',
    name: 'The Writer’s Desk Presentation Hamper',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Ready-to-Gift Box',
    giftType: 'ready',
    price: 3499,
    originalPrice: 3999,
    rating: 4.9,
    reviewCount: 134,
    image: heroStationeryImg,
    imagePresetKey: 'hero',
    shortDescription: 'Complete writer’s gift box with cobalt linen journal, brass fountain pen, Aurora blue ink & correspondence cards.',
    description:
      'Built for thinkers, authors, graduates, and journal enthusiasts. Combines our signature cobalt linen hardcover journal with a balanced fountain pen, bottled blue ink, and cotton envelopes.',
    variants: {
      label: 'Box Theme',
      options: ['Classic Cobalt & Brass', 'Monochrome Slate'],
    },
    customizable: false,
    dispatchTime: 'Ready to ship today',
    inStock: true,
    stockCount: 11,
    tag: 'Ready to Gift',
    specs: [
      { label: 'Inside Box', value: 'Cobalt Journal, Fountain Pen, Ink Bottle, 15 Cards' },
      { label: 'Box Finish', value: 'Linen-wrapped presentation box' },
      { label: 'Gift Note', value: 'Complimentary printed enclosure card' },
      { label: 'Delivery', value: 'Double-walled gift-safe shipping carton' },
    ],
    reviews: [
      {
        id: 'r11',
        author: 'Kabir Sen',
        role: 'Author, Kolkata',
        rating: 5,
        date: '27 Oct 2026',
        comment: 'Bought this for my sister’s graduation. Opening it felt like unboxing a heirloom piece.',
      },
    ],
  },
  {
    id: 'architect-desk-refresh-hamper',
    sku: 'TC-GR-303',
    name: 'The Architect’s Workspace Gift Set',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Ready-to-Gift Box',
    giftType: 'ready',
    price: 2599,
    rating: 4.8,
    reviewCount: 89,
    image: deskOrganizerImg,
    imagePresetKey: 'desk',
    shortDescription: 'Ready-to-gift desk upgrade featuring the Slate & Oak organizer, 15cm brass ruler, dot-grid notebook & fineliners.',
    description:
      'An effortless housewarming, promotion, or corporate milestone gift. Packed in a clean textured sleeve box with zero plastic foam.',
    variants: {
      label: 'Edition',
      options: ['Standard Studio Edition', 'Deluxe (+ Ceramic Mug)'],
    },
    customizable: false,
    dispatchTime: 'Ready to ship today',
    inStock: true,
    stockCount: 16,
    tag: 'Ready to Gift',
    specs: [
      { label: 'Inside Box', value: 'Desk Organizer, Brass Ruler, Pocket Book, 3 Fineliners' },
      { label: 'Packaging', value: 'Recyclable rigid gift sleeve' },
      { label: 'Ideal For', value: 'Promotions, Architects, Engineers, Graduates' },
      { label: 'Gift Receipt', value: 'Included with zero pricing shown' },
    ],
    reviews: [
      {
        id: 'r12',
        author: 'Nikhil Joshi',
        role: 'Engineering Manager, Bengaluru',
        rating: 5,
        date: '03 Nov 2026',
        comment: 'Clean aesthetic that fits any modern desk. Delivered in 2 days neatly gift-boxed.',
      },
    ],
  },

  // ================= GIFTS: CUSTOM PERSONALIZED =================
  {
    id: 'personalized-keepsake-journal-gift',
    sku: 'TC-GC-401',
    name: 'Personalized Keepsake Journal & Page Dedication',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Custom Personalized Gift',
    giftType: 'custom',
    price: 1599,
    originalPrice: 1899,
    rating: 5.0,
    reviewCount: 192,
    image: notebooksImg,
    imagePresetKey: 'notebooks',
    shortDescription: 'Write their name on the linen cover and print a heartfelt personal dedication right on the opening page.',
    description:
      'Turn an everyday journal into a one-of-a-kind keepsake. Customize both the foil-stamped cover title and a custom printed dedication message on page one, presented in a ribboned gift sleeve.',
    variants: {
      label: 'Cover Color',
      options: ['Prussian Blue Linen', 'Alabaster Linen', 'Cool Slate Linen'],
    },
    customizable: true,
    printSurface: 'notebook',
    placements: ['Cover Title + Page 1 Dedication', 'Cover Monogram Only'],
    defaultCustomText: 'FOR ANANYA',
    customizationFee: 0,
    dispatchTime: 'Custom crafted in 48 hrs',
    inStock: true,
    stockCount: 27,
    tag: 'Custom Gift',
    specs: [
      { label: 'Personalization', value: 'Foil Cover + Custom Printed Opening Page' },
      { label: 'Paper', value: '120gsm Acid-Free Archival Cream' },
      { label: 'Gift Box', value: 'Included with satin ribbon' },
      { label: 'Preview', value: 'Live interactive preview before checkout' },
    ],
    reviews: [
      {
        id: 'r13',
        author: 'Shreya Kapoor',
        role: 'Verified Buyer, Mumbai',
        rating: 5,
        date: '14 Nov 2026',
        comment: 'Having my message printed cleanly on the first page made my best friend tear up. Gorgeous quality.',
      },
    ],
  },
  {
    id: 'custom-printed-tee-tote-gift-pack',
    sku: 'TC-GC-402',
    name: 'Custom Printed Apparel & Tote Gift Duo',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Custom Personalized Gift',
    giftType: 'custom',
    price: 1399,
    originalPrice: 1649,
    rating: 4.9,
    reviewCount: 158,
    image: printApparelImg,
    imagePresetKey: 'apparel',
    shortDescription: 'Write a custom quote, date, or upload a shared artwork printed across a 240gsm cotton tee and canvas tote.',
    description:
      'Perfect for birthdays, anniversaries, college clubs, and creative teams. Both the heavyweight cotton t-shirt and matching canvas tote carry your personalized design, folded inside our gift box.',
    variants: {
      label: 'T-Shirt Size',
      options: ['Small (S)', 'Medium (M)', 'Large (L)', 'Extra Large (XL)'],
    },
    customizable: true,
    printSurface: 'shirt',
    placements: ['Matching Chest & Tote Print', 'Minimalist Monogram Set'],
    defaultCustomText: 'EST. 2026 · ALWAYS',
    customizationFee: 0,
    dispatchTime: 'Custom printed in 48 hrs',
    inStock: true,
    stockCount: 33,
    tag: 'Custom Gift',
    specs: [
      { label: 'Set Includes', value: '1 Custom 240gsm Tee + 1 Custom 340gsm Tote' },
      { label: 'Artwork', value: 'Custom typography or uploaded PNG/JPG' },
      { label: 'Packaging', value: 'Folded in branded gift box with tissue' },
      { label: 'Wash Durability', value: 'Fade-resistant water-based pigments' },
    ],
    reviews: [
      {
        id: 'r14',
        author: 'Rishi Agarwal',
        role: 'Verified Buyer, Jaipur',
        rating: 5,
        date: '08 Nov 2026',
        comment: 'Super easy to preview our text right on the shirt before ordering. Arrived boxed and ready to gift.',
      },
    ],
  },
  {
    id: 'monogrammed-mug-card-gift-duo',
    sku: 'TC-GC-403',
    name: 'Custom Printed Ceramic Mug & Note Gift Box',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Custom Personalized Gift',
    giftType: 'custom',
    price: 1149,
    rating: 4.9,
    reviewCount: 121,
    image: ceramicMugImg,
    imagePresetKey: 'mug',
    shortDescription: 'Personalize our cobalt-rim matte ceramic mug with their name or favorite phrase, paired with a printed gift card.',
    description:
      'Thoughtful, practical, and deeply personal. Your custom typography or uploaded illustration is kiln-printed onto our architectural matte mug and boxed alongside a matching cotton message card.',
    variants: {
      label: 'Gift Box Style',
      options: ['Navy Ribbon Box', 'Minimalist Alabaster Box'],
    },
    customizable: true,
    printSurface: 'mug',
    placements: ['Front Center Text', 'Name + Date Two-Line'],
    defaultCustomText: 'BREWED FOR ROHAN',
    customizationFee: 0,
    dispatchTime: 'Custom printed in 48 hrs',
    inStock: true,
    stockCount: 25,
    tag: 'Custom Gift',
    specs: [
      { label: 'Mug', value: '350ml Matte Stoneware with Cobalt Rim' },
      { label: 'Card', value: '300gsm Cotton Note Card with your message' },
      { label: 'Print', value: 'Permanent kiln-fired imprint' },
      { label: 'Box', value: 'Cushioned gift presentation carton' },
    ],
    reviews: [
      {
        id: 'r15',
        author: 'Tanvi Joshi',
        role: 'Verified Buyer, Ahmedabad',
        rating: 5,
        date: '18 Nov 2026',
        comment: 'Ordered for my mentor with her favorite quote. The matte finish feels so refined compared to regular mugs.',
        status: 'approved',
      },
    ],
    badges: { recommended: true, newArrival: true },
    bulkSlabs: [
      { minQty: 10, discountPercent: 10, label: 'Team Gift Pack' },
      { minQty: 50, discountPercent: 18, label: 'Corporate Slab' },
    ],
    storeAttributes: { occasion: 'Mentors & Birthdays' },
  },
  {
    id: 'bulk-a4-copier-exam-paper',
    sku: 'TC-ST-099',
    name: 'True Colors Bright White A4 75gsm Copier & Study Paper (500 Sheets)',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Paper & Reams',
    price: 295,
    originalPrice: 360,
    rating: 4.9,
    reviewCount: 418,
    image: heroStationeryImg,
    imagePresetKey: 'hero',
    shortDescription:
      'Jam-free 75gsm high-brightness A4 sheets (500 sheets per ream) for everyday home, study, and office printing.',
    description:
      'Built for smooth laser, inkjet, and double-sided everyday printing at home, college, or office. Pick a single 500-sheet ream or multi-ream pack with GST billing and fast Gwalior delivery.',
    variants: {
      label: 'Paper Grade',
      options: ['75gsm (500 Sheets / Ream)', '80gsm Executive (500 Sheets)', '100gsm Presentation (250 Sheets)'],
    },
    customizable: false,
    dispatchTime: 'Same-day dispatch in Gwalior',
    inStock: true,
    stockCount: 2500,
    tag: 'Everyday Essential',
    unitLabel: 'ream',
    badges: { bestSeller: true, recommended: true },
    bulkSlabs: [
      { minQty: 5, discountPercent: 10, label: '5+ Reams (2,500 Sheets)' },
      { minQty: 10, discountPercent: 16, label: '10+ Reams (5,000 Sheets)' },
      { minQty: 25, discountPercent: 24, label: 'Institutional Carton' },
    ],
    storeAttributes: { paperGsm: '75gsm High-Bright', packSize: '500 Sheets / Ream' },
    specs: [
      { label: 'Brightness', value: '96% ISO Bright White' },
      { label: 'Pack Size', value: '500 A4 Sheets per Ream' },
      { label: 'Compatibility', value: 'Duplex Laser, Inkjet & High-Speed Copiers' },
      { label: 'GST Billing', value: '12% GST Invoice Included' },
    ],
    reviews: [
      {
        id: 'r16',
        author: 'Sandeep Tiwari',
        role: 'Coaching Director, City Centre Gwalior',
        rating: 5,
        date: '22 Nov 2026',
        comment:
          'We order 20 reams every month for test series papers. Zero paper jams and True Colors delivers same day in Gwalior with clean GST bills.',
        status: 'approved',
      },
    ],
  },
];

export const SAMPLE_DEMO_ORDER: OrderRecord = {
  orderId: 'TC-2026-8419',
  storeKey: 'gifts',
  placedAt: '24 Nov 2026, 11:15 AM',
  estimatedDelivery: '28 Nov 2026',
  statusStep: 3,
  statusLabel: 'Quality Check — Inspecting & Packing Hamper',
  paymentMethod: 'upi-card',
  giftWrap: true,
  giftNote: 'Wishing you a colourful new chapter — warm wishes from Gwalior!',
  gstBreakdown: { taxableValue: 2096, gstAmount: 251, gstRate: 12 },
  subtotal: 2498,
  discount: 250,
  shipping: 0,
  total: 2347,
  customer: {
    fullName: 'Aarav Shrivastava',
    phone: '+91 98264 51190',
    address: '14 Patel Nagar, City Centre',
    city: 'Gwalior',
    pinCode: '474011',
  },
  items: [
    {
      productId: 'personalized-keepsake-journal-gift',
      name: 'Personalized Keepsake Journal & Page Dedication',
      variant: 'Prussian Blue Linen',
      quantity: 1,
      unitPrice: 1599,
      customSummary: 'Text: "FOR ANANYA" · Editorial Serif · Burnished Gold · Cover Title + Page 1 Dedication',
    },
    {
      productId: 'custom-heavyweight-cotton-tee',
      name: 'Heavyweight Custom Printed T-Shirt',
      variant: 'Large (L)',
      quantity: 1,
      unitPrice: 899,
      customSummary: 'Text: "DESIGNED TO LAST" · Modern Sans · Prussian Ink · Center Chest',
    },
  ],
};

export const SAMPLE_TRACKER_ORDERS: OrderRecord[] = [
  {
    orderId: 'TC-ST-2026',
    storeKey: 'stationery',
    placedAt: '25 Nov 2026, 09:40 AM',
    estimatedDelivery: '27 Nov 2026',
    statusStep: 4,
    statusLabel: 'Out for Delivery — Express Indian Courier',
    paymentMethod: 'upi-card',
    giftWrap: false,
    gstBreakdown: { taxableValue: 2526, gstAmount: 303, gstRate: 12 },
    subtotal: 3059,
    discount: 230,
    shipping: 0,
    total: 2829,
    customer: {
      fullName: 'Aarav Shrivastava',
      phone: '+91 98264 51190',
      address: '14 Patel Nagar, City Centre',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [
      {
        productId: 'a4-bright-copier-paper-pack',
        name: '75 GSM Bright A4 Copier Paper Ream (500 Sheets)',
        variant: '5 Reams (2,500 Sheets)',
        quantity: 5,
        unitPrice: 306,
      },
      {
        productId: 'archival-linen-notebook-set',
        name: 'Archival Linen Hardcover Notebook Set',
        variant: '5mm Dot Grid',
        quantity: 1,
        unitPrice: 1299,
      },
    ],
  },
  {
    orderId: 'TC-PR-2026',
    storeKey: 'printing',
    placedAt: '26 Nov 2026, 02:15 PM',
    estimatedDelivery: '29 Nov 2026',
    statusStep: 2,
    statusLabel: 'Printing — Active at True Colors Studio, Gwalior',
    paymentMethod: 'upi-card',
    giftWrap: false,
    gstBreakdown: { taxableValue: 2943, gstAmount: 353, gstRate: 12 },
    subtotal: 3296,
    discount: 0,
    shipping: 0,
    total: 3296,
    customer: {
      fullName: 'Aarav Shrivastava',
      phone: '+91 98264 51190',
      address: '14 Patel Nagar, City Centre',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [
      {
        productId: 'custom-heavyweight-cotton-tee',
        name: 'Heavyweight Custom Printed T-Shirt',
        variant: 'Medium (M)',
        quantity: 2,
        unitPrice: 899,
        customSummary: 'Text: "GWALIOR RUN CLUB" · Modern Sans · Cobalt Blue · Center Chest',
      },
      {
        productId: 'letterpress-business-card-suite',
        name: '600gsm Letterpress Business Cards & Folders',
        variant: '100 Letterpress Cards',
        quantity: 1,
        unitPrice: 1498,
        customSummary: 'Text: "TRUE COLORS STUDIO" · Editorial Serif · Prussian Ink',
      },
    ],
  },
  SAMPLE_DEMO_ORDER,
];

export function serializeProducts(products: Product[]): SerializedProduct[] {
  return products.map(({ image, imagePresetKey, ...rest }) => {
    const customImageDataUrl = typeof image === 'string' ? image : undefined;
    return {
      ...rest,
      imagePresetKey: imagePresetKey ?? 'notebooks',
      customImageDataUrl,
    };
  });
}

export function deserializeProducts(serialized: SerializedProduct[]): Product[] {
  return serialized.map(({ customImageDataUrl, imagePresetKey, ...rest }) => {
    const preset = IMAGE_PRESETS[imagePresetKey] ?? IMAGE_PRESETS.notebooks;
    return {
      ...rest,
      imagePresetKey: imagePresetKey ?? 'notebooks',
      image: customImageDataUrl || preset.src,
    };
  });
}

export function isProductAvailable(product: Product): boolean {
  return product.inStock && product.stockCount > 0;
}

export function formatINR(amount: number): string {
  return `₹${new Intl.NumberFormat('en-IN').format(Math.round(amount))}`;
}

export function getDiscountPercent(price: number, originalPrice?: number): number | null {
  if (!originalPrice || originalPrice <= price) return null;
  const pct = Math.round(((originalPrice - price) / originalPrice) * 100);
  return pct >= 5 ? pct : null;
}

export function getRecommendedProducts(
  products: Product[],
  wishlistIds: string[],
  orders: OrderRecord[],
  limit = 6
): { products: Product[]; reason: string } {
  const available = products.filter(isProductAvailable);
  if (available.length === 0) return { products: [], reason: 'Popular across India' };

  const deptWeights = new Map<Department, number>();
  const subcatWeights = new Map<string, number>();
  const orderedIds = new Set<string>();

  for (const id of wishlistIds) {
    const prod = products.find((p) => p.id === id);
    if (prod) {
      deptWeights.set(prod.department, (deptWeights.get(prod.department) ?? 0) + 3);
      subcatWeights.set(prod.subcategory, (subcatWeights.get(prod.subcategory) ?? 0) + 4);
    }
  }

  for (const ord of orders) {
    for (const item of ord.items) {
      if (item.productId) orderedIds.add(item.productId);
      const prod = products.find(
        (p) => p.id === item.productId || p.name === item.name
      );
      if (prod) {
        deptWeights.set(prod.department, (deptWeights.get(prod.department) ?? 0) + 2);
        subcatWeights.set(prod.subcategory, (subcatWeights.get(prod.subcategory) ?? 0) + 3);
      }
    }
  }

  const hasSignals = wishlistIds.length > 0 || orders.length > 0;

  const scored = available.map((prod) => {
    let score = prod.rating * 2 + Math.min(2, prod.reviewCount / 100);
    // Boost stationery essentials slightly as baseline recommendation
    if (prod.department === 'stationery') score += 1.5;
    if (hasSignals) {
      score += deptWeights.get(prod.department) ?? 0;
      score += subcatWeights.get(prod.subcategory) ?? 0;
      // Gently de-prioritize exact already-wishlisted or already-bought items to surface fresh picks
      if (wishlistIds.includes(prod.id)) score -= 1.2;
      if (orderedIds.has(prod.id)) score -= 1.8;
    }
    return { prod, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const reason =
    wishlistIds.length > 0 && orders.length > 0
      ? 'Based on your saved favourites & past orders'
      : wishlistIds.length > 0
        ? 'Inspired by your saved wishlist'
        : orders.length > 0
          ? 'Picked from your recent order history'
          : 'Top-rated stationery & gifting picks across India';

  return {
    products: scored.slice(0, limit).map((s) => s.prod),
    reason,
  };
}

export function getProductBulkSlabs(product: Product): BulkSlab[] {
  if (product.bulkSlabs && product.bulkSlabs.length > 0) {
    return [...product.bulkSlabs].sort((a, b) => a.minQty - b.minQty);
  }
  if (product.department === 'stationery') {
    return [
      { minQty: 10, discountPercent: 10, label: 'Study Group / Office' },
      { minQty: 50, discountPercent: 16, label: 'Coaching / School Bulk' },
      { minQty: 200, discountPercent: 22, label: 'Institutional Wholesale' },
    ];
  }
  if (product.department === 'printing') {
    return [
      { minQty: 15, discountPercent: 12, label: 'Startup / Club Run' },
      { minQty: 50, discountPercent: 18, label: 'College Fest Batch' },
      { minQty: 200, discountPercent: 25, label: 'Commercial Press Rate' },
    ];
  }
  return [
    { minQty: 10, discountPercent: 10, label: 'Family / Team Box' },
    { minQty: 30, discountPercent: 16, label: 'Festive Corporate Pack' },
    { minQty: 100, discountPercent: 22, label: 'Event Bulk Hamper' },
  ];
}

export function getProductBadges(product: Product): ProductBadges {
  if (product.badges) return product.badges;
  return {
    bestSeller: product.reviewCount >= 180 || product.tag?.toLowerCase().includes('best'),
    recommended: product.rating >= 4.9,
    newArrival: product.reviewCount <= 75 || product.tag?.toLowerCase().includes('new'),
  };
}

export function getApprovedReviews(product: Product): ProductReview[] {
  return product.reviews.filter((r) => r.status !== 'hidden');
}

export function calculateBulkPricing(
  baseUnitPrice: number,
  quantity: number,
  slabs: BulkSlab[]
): {
  effectiveUnitPrice: number;
  discountPercent: number;
  totalPrice: number;
  totalSavings: number;
  activeSlab: BulkSlab | null;
  nextSlab: BulkSlab | null;
  nextSlabHint: string | null;
} {
  const safeQty = Math.max(1, Math.floor(quantity));
  const sorted = [...slabs].sort((a, b) => a.minQty - b.minQty);
  let activeSlab: BulkSlab | null = null;
  for (const slab of sorted) {
    if (safeQty >= slab.minQty) activeSlab = slab;
  }
  const nextSlab = sorted.find((s) => s.minQty > safeQty) ?? null;

  const discountPercent = activeSlab?.discountPercent ?? 0;
  const effectiveUnitPrice = Math.round(baseUnitPrice * (1 - discountPercent / 100));
  const totalPrice = effectiveUnitPrice * safeQty;
  const totalSavings = Math.max(0, baseUnitPrice * safeQty - totalPrice);

  let nextSlabHint: string | null = null;
  if (nextSlab) {
    const nextUnit = Math.round(baseUnitPrice * (1 - nextSlab.discountPercent / 100));
    const unitsNeeded = nextSlab.minQty - safeQty;
    const totalSavedAtNext = (baseUnitPrice - nextUnit) * nextSlab.minQty;
    nextSlabHint = `Add ${unitsNeeded} more to reach ${nextSlab.minQty} units (${nextSlab.discountPercent}% off → ${formatINR(nextUnit)}/unit, saving ${formatINR(totalSavedAtNext)} total)`;
  }

  return {
    effectiveUnitPrice,
    discountPercent,
    totalPrice,
    totalSavings,
    activeSlab,
    nextSlab,
    nextSlabHint,
  };
}

export function getEstimatedDeliveryDate(daysToAdd = 3): string {
  const d = new Date();
  d.setDate(d.getDate() + daysToAdd);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
