export function publicConfig() {
  return {
    supportEmail: process.env.SUPPORT_EMAIL || '',
    supportPhone: process.env.SUPPORT_PHONE || '+256768359818',
    supportPhones: (process.env.SUPPORT_PHONE || '+256768359818,+256774861658').split(',').map(value => value.trim()),
    serviceArea: process.env.SERVICE_AREA || 'Kampala, Ntinda',
    currency: 'UGX', minimumFee: 20000,
    paymentPolicy: 'Pay your handyman directly by cash or mobile money. The platform does not collect payments.',
  };
}
