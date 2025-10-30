// API Types based on OpenAPI spec
export interface Person {
  first_name?: string;
  last_name?: string;
  dob?: string;
  email: string;
  phone?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zipcode: string;
  prior_insurance?: boolean;
  lapse_days?: number;
  home_owner?: boolean;
}

export interface Driver {
  first_name: string;
  last_name: string;
  dob: string;
  license_state?: string;
  years_licensed: number;
  accidents_last_5y?: number;
  violations_last_3y?: number;
}

export interface Vehicle {
  vin?: string;
  year: number;
  make: string;
  model: string;
  ownership?: 'own' | 'lease' | 'finance';
  primary_use: 'commute' | 'pleasure' | 'business';
  annual_miles?: number;
  garaging_zip: string;
}

export interface HomeBundle {
  homeowners_selected?: boolean;
  home_details?: {
    property_value?: number;
    year_built?: number;
    construction_type?: string;
    security_system?: boolean;
  };
}

export interface QuoteRequest {
  person: Person;
  drivers?: Driver[];
  vehicles?: Vehicle[];
  bundle?: HomeBundle;
}

export interface PremiumBreakdown {
  per_vehicle: Array<{
    year: number;
    make: string;
    model: string;
    base: number;
    surcharges: number;
    discounts: number;
    subtotal: number;
  }>;
  policy_fee: number;
  state_surcharge: number;
  final_6mo: number;
  final_12mo: number;
}

export interface PrefillStatus {
  matched: boolean;
  basis: 'email+zip' | 'phone+zip' | 'email' | 'phone' | 'name+zip' | 'none';
  customer_id: string | null;
}

export interface QuoteResponse {
  quote_id: string;
  prefill: PrefillStatus;
  rated_person: Person;
  rated_drivers: Driver[];
  rated_vehicles: Vehicle[];
  discounts_applied: string[];
  premium_breakdown: PremiumBreakdown;
  created_at: string;
  next_steps: string;
}

export interface Customer {
  customer_id: string;
  person: Person;
  drivers: Driver[];
  vehicles: Vehicle[];
}

// Environment type
export interface Env {
  KING_CLIENT_ID: string;
  KING_CLIENT_SECRET: string;
  KING_API_BASE_URL?: string; // Optional: External API base URL (set as Cloudflare secret)
}