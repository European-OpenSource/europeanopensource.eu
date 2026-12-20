export interface PriceData {
  /**
   * Current price amount
   */
  amount: number;

  /**
   * ISO 4217 currency code (e.g. "EUR", "USD")
   */
  currency: string;

  /**
   * Original price before discount: rendered struck-through
   */
  compareAt?: number;
}
