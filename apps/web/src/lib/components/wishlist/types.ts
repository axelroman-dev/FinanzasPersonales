/** Datos de un producto existente para editarlo */
export type WishlistFormData = {
  id: string;
  name: string;
  url: string | null;
  price: number;
  currency: string;
  targetPrice: number | null;
  purchased: boolean;
};
