import type { Locale } from '@/lib/types'

export const SUPPORT_TITLE: Record<Locale, string> = {
  he: 'תמכו באוצר חכמים',
  en: 'Support Ozar Chachamim',
  ru: 'Поддержите «Оцар Хахамим»',
}

export const SUPPORT_LINKS = [
  { label: 'bit', href: 'https://www.bitpay.co.il/app/me/04F61CB9-635D-10F9-040E-8AD9B0A05BEA1BF4' },
  { label: 'PayPal', href: 'https://paypal.me/avgpaypal' },
] as const

// The footer's accessible names (the visible words stay SUPPORT_TITLE, "bit" and "PayPal").
export const SUPPORT_FOOTER_LABEL: Record<Locale, string> = {
  he: 'תמיכה בפרויקט',
  en: 'Project support',
  ru: 'Поддержка проекта',
}

// Said after the visible name of a payment link: where it goes, and that it opens a new tab.
export const SUPPORT_LINK_NOTE: Record<Locale, string> = {
  he: 'תשלום לתמיכה בפרויקט, נפתח בלשונית חדשה',
  en: 'payment to support the project, opens in a new tab',
  ru: 'платёж в поддержку проекта, откроется в новой вкладке',
}
