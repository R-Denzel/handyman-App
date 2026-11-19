const categories = ['PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'PAINTING', 'APPLIANCE_REPAIR', 'HVAC', 'GENERAL'];
export function servicePrices() {
  return Object.fromEntries(categories.map(category => {
    const price = Number(process.env[`PRICE_${category}_UGX`] || 20000);
    return [category, Number.isSafeInteger(price) && price > 0 ? price : null];
  }));
}
