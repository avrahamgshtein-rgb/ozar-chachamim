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
