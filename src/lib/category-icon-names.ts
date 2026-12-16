/**
 * Los nombres de los iconos de categoría, sin los componentes: lo usa el
 * servidor para validar sin cargar React ni @tabler/icons-react. Los
 * componentes están en lib/category-icons.
 */

/**
 * Iconos de categoría (Tabler). Se guarda el nombre en kebab-case de Tabler,
 * p. ej. "shopping-cart". Es una selección curada en lugar de los miles de
 * Tabler: así el selector se puede recorrer y el bundle no carga todos.
 */
export const CATEGORY_ICON_GROUPS: { label: string; icons: string[] }[] = [
  {
    label: "Comida y bebida",
    icons: [
      "tools-kitchen-2",
      "shopping-cart",
      "basket",
      "burger",
      "pizza",
      "coffee",
      "cup",
      "beer",
      "glass-full",
      "bread",
      "apple",
      "carrot",
      "meat",
      "fish",
      "ice-cream",
      "candy",
      "cookie",
      "salad",
      "soup",
      "egg",
      "milk",
      "bottle",
      "chef-hat",
    ],
  },
  {
    label: "Transporte",
    icons: [
      "car",
      "car-suv",
      "gas-station",
      "bus",
      "train",
      "plane",
      "motorbike",
      "bike",
      "scooter",
      "ship",
      "parking",
      "road",
      "tool",
      "steering-wheel",
      "car-garage",
      "map-pin",
      "route",
    ],
  },
  {
    label: "Hogar",
    icons: [
      "home",
      "building",
      "bed",
      "sofa",
      "armchair",
      "lamp",
      "bulb",
      "plug",
      "bolt",
      "droplet",
      "flame",
      "wifi",
      "device-tv",
      "air-conditioning",
      "wash-machine",
      "fridge",
      "hammer",
      "paint",
      "plant",
      "key",
      "trash",
    ],
  },
  {
    label: "Salud",
    icons: [
      "heartbeat",
      "heart",
      "stethoscope",
      "pill",
      "vaccine",
      "first-aid-kit",
      "dental",
      "eye-check",
      "hospital",
      "barbell",
      "run",
      "yoga",
      "massage",
    ],
  },
  {
    label: "Compras",
    icons: [
      "shopping-bag",
      "shirt",
      "shoe",
      "hanger",
      "diamond",
      "eyeglass",
      "device-laptop",
      "device-mobile",
      "headphones",
      "device-gamepad-2",
      "camera",
      "gift",
      "tag",
      "package",
      "truck-delivery",
    ],
  },
  {
    label: "Entretenimiento",
    icons: [
      "movie",
      "device-tv-old",
      "music",
      "ticket",
      "confetti",
      "ball-football",
      "ball-basketball",
      "palette",
      "book",
      "books",
      "puzzle",
      "brand-netflix",
      "brand-spotify",
      "microphone-2",
      "masks-theater",
    ],
  },
  {
    label: "Educación",
    icons: [
      "school",
      "book-2",
      "notebook",
      "pencil",
      "backpack",
      "certificate",
      "language",
      "atom",
    ],
  },
  {
    label: "Finanzas",
    icons: [
      "wallet",
      "cash",
      "coin",
      "coins",
      "credit-card",
      "building-bank",
      "pig-money",
      "receipt",
      "receipt-tax",
      "file-invoice",
      "report-money",
      "chart-line",
      "trending-up",
      "trending-down",
      "percentage",
      "briefcase",
      "businessplan",
      "calculator",
      "lock",
      "adjustments-horizontal",
      "arrows-exchange",
    ],
  },
  {
    label: "Personas y mascotas",
    icons: [
      "user",
      "users",
      "baby-carriage",
      "friends",
      "paw",
      "dog",
      "cat",
      "cut",
      "scissors",
    ],
  },
  {
    label: "Viajes",
    icons: [
      "luggage",
      "beach",
      "mountain",
      "tent",
      "world",
      "map",
      "id",
      "building-skyscraper",
    ],
  },
  {
    label: "Servicios",
    icons: [
      "phone",
      "device-sim",
      "cloud",
      "server",
      "shield-check",
      "umbrella",
      "file-text",
      "mail",
    ],
  },
  {
    label: "Otros",
    icons: [
      "dots",
      "category",
      "star",
      "bookmark",
      "flag",
      "calendar",
      "clock",
      "alert-circle",
      "question-mark",
    ],
  },
];

const NAMES = new Set(CATEGORY_ICON_GROUPS.flatMap((g) => g.icons));

export function isCategoryIcon(name: string): boolean {
  return NAMES.has(name);
}

/** Nombres de lucide que se usaban antes de pasar a Tabler (respaldos viejos) */
const LEGACY_ICONS: Record<string, string> = {
  Utensils: "tools-kitchen-2",
  Car: "car",
  Home: "home",
  Film: "movie",
  Heart: "heartbeat",
  ShoppingBag: "shopping-bag",
  GraduationCap: "school",
  Receipt: "receipt",
  Briefcase: "briefcase",
  TrendingUp: "trending-up",
  Circle: "dots",
  SlidersHorizontal: "adjustments-horizontal",
};

/** Icono válido de Tabler para guardar, traduciendo los viejos; si no, null */
export function normalizeCategoryIcon(name: string | null | undefined): string | null {
  if (!name) return null;
  if (isCategoryIcon(name)) return name;
  return LEGACY_ICONS[name] ?? null;
}
