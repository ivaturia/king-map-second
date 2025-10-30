import type { 
  QuoteRequest, 
  QuoteResponse, 
  Person, 
  Driver, 
  Vehicle, 
  HomeBundle, 
  PremiumBreakdown,
  Customer,
  PrefillStatus
} from './types';

// In-memory storage for demo purposes
// In production, this would use Cloudflare KV or D1 database
const QUOTES_STORE = new Map<string, QuoteResponse>();
const CUSTOMERS_STORE = new Map<string, Customer>();
const TOKENS_STORE = new Map<string, { expires_at: number; client_id: string }>();

// Demo data
const DEMO_CUSTOMER: Customer = {
  customer_id: "CUST-123",
  person: {
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    email: "john@example.com",
    phone: "555-123-4567",
    address1: "123 Main St",
    city: "Anytown",
    state: "CA",
    zipcode: "20871",
    prior_insurance: true,
    home_owner: true
  },
  drivers: [{
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    license_state: "CA",
    years_licensed: 15,
    accidents_last_5y: 0,
    violations_last_3y: 0
  }],
  vehicles: [{
    vin: "1HGCM82633A123456",
    year: 2021,
    make: "Toyota",
    model: "Camry",
    ownership: "own",
    primary_use: "commute",
    annual_miles: 12000,
    garaging_zip: "20871"
  }]
};

// Initialize demo data
CUSTOMERS_STORE.set("CUST-123", DEMO_CUSTOMER);

const DEMO_QUOTE: QuoteResponse = {
  quote_id: "89e2aefe-a42c-4f7b-80fb-3fce196bf18b",
  prefill: {
    matched: true,
    basis: "email+zip",
    customer_id: "CUST-123"
  },
  rated_person: DEMO_CUSTOMER.person,
  rated_drivers: DEMO_CUSTOMER.drivers,
  rated_vehicles: DEMO_CUSTOMER.vehicles,
  discounts_applied: ["safe_driver", "multi_car"],
  premium_breakdown: {
    per_vehicle: [{
      year: 2021,
      make: "Toyota",
      model: "Camry",
      base: 800,
      surcharges: 0,
      discounts: 100,
      subtotal: 700
    }],
    policy_fee: 50,
    state_surcharge: 25,
    final_6mo: 775,
    final_12mo: 1550
  },
  created_at: "2025-01-28T12:00:00Z",
  next_steps: "Review and accept your quote to begin coverage"
};

QUOTES_STORE.set("89e2aefe-a42c-4f7b-80fb-3fce196bf18b", DEMO_QUOTE);

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: string;
  missingFields?: string[];
}

// OAuth token generation (demo implementation)
function generateAccessToken(clientId: string): string {
  const token = `demo_token_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  TOKENS_STORE.set(token, {
    expires_at: Date.now() + (3600 * 1000), // 1 hour
    client_id: clientId
  });
  return token;
}

// Validate access token
function validateToken(token: string): boolean {
  const tokenData = TOKENS_STORE.get(token);
  if (!tokenData) return false;
  if (Date.now() > tokenData.expires_at) {
    TOKENS_STORE.delete(token);
    return false;
  }
  return true;
}

// Calculate premium (demo logic)
function calculatePremium(request: QuoteRequest): PremiumBreakdown {
  const vehicles = request.vehicles || [];
  const per_vehicle = vehicles.map(vehicle => {
    let base = 600; // Base premium
    
    // Age-based adjustments
    if (request.person.dob) {
      const age = new Date().getFullYear() - new Date(request.person.dob).getFullYear();
      if (age < 25) base += 200;
      else if (age > 65) base += 100;
    }
    
    // Vehicle age adjustment
    if (vehicle.year < 2015) base += 100;
    else if (vehicle.year > 2020) base -= 50;
    
    // Usage adjustment
    if (vehicle.primary_use === 'business') base += 150;
    else if (vehicle.primary_use === 'pleasure') base -= 50;
    
    // Driver experience (if available)
    const drivers = request.drivers || [];
    const primaryDriver = drivers[0];
    if (primaryDriver && primaryDriver.years_licensed < 3) base += 100;
    else if (primaryDriver && primaryDriver.years_licensed > 10) base -= 50;
    
    const discounts = 50; // Demo discount
    const surcharges = 0;
    const subtotal = base + surcharges - discounts;
    
    return {
      year: vehicle.year,
      make: vehicle.make,
      model: vehicle.model,
      base,
      surcharges,
      discounts,
      subtotal
    };
  });
  
  const subtotal = per_vehicle.reduce((sum, v) => sum + v.subtotal, 0);
  const policy_fee = 50;
  const state_surcharge = 25;
  const final_6mo = subtotal + policy_fee + state_surcharge;
  const final_12mo = final_6mo * 2;
  
  return {
    per_vehicle,
    policy_fee,
    state_surcharge,
    final_6mo,
    final_12mo
  };
}

// Check for customer prefill
function checkPrefill(request: QuoteRequest): PrefillStatus {
  // Check by email + zip
  if (request.person.email && request.person.zipcode) {
    for (const [customerId, customer] of CUSTOMERS_STORE) {
      if (customer.person.email === request.person.email && 
          customer.person.zipcode === request.person.zipcode) {
        return {
          matched: true,
          basis: "email+zip",
          customer_id: customerId
        };
      }
    }
  }
  
  return {
    matched: false,
    basis: "none",
    customer_id: null
  };
}

export const api = {
  // OAuth token endpoint
  async getOAuthToken(grantType: string, clientId: string, clientSecret: string): Promise<ApiResponse<any>> {
    if (grantType !== 'client_credentials') {
      return {
        success: false,
        error: 'Only client_credentials grant type is supported'
      };
    }
    
    // Demo validation - in production, validate against your auth system
    if (!clientId || !clientSecret) {
      return {
        success: false,
        error: 'Invalid client credentials'
      };
    }

    const accessToken = generateAccessToken(clientId);
    
    return {
      success: true,
      data: {
        token_type: 'Bearer',
        access_token: accessToken,
        expires_in: 3600,
        refresh_token: `refresh_${accessToken}`
      }
    };
  },

  // Get quote by ID
  async getQuoteById(quoteId: string, accessToken?: string): Promise<ApiResponse<QuoteResponse>> {
    if (!accessToken || !validateToken(accessToken)) {
    return {
      success: false,
        error: 'Unauthorized'
      };
    }
    
    const quote = QUOTES_STORE.get(quoteId);
    if (!quote) {
      return {
        success: false,
        error: 'Quote not found'
      };
    }
    
    return {
      success: true,
      data: quote
    };
  },

  // Get quote by email and ZIP
  async getQuoteByEmailAndZip(email: string, zip: string, accessToken?: string): Promise<ApiResponse<QuoteResponse>> {
    if (!accessToken || !validateToken(accessToken)) {
      return {
        success: false,
        error: 'Unauthorized'
      };
    }
    
    for (const quote of QUOTES_STORE.values()) {
      if (quote.rated_person.email === email && quote.rated_person.zipcode === zip) {
        return {
          success: true,
          data: quote
        };
      }
    }
    
    return {
      success: false,
      error: 'No quote found for the provided email and ZIP code'
    };
  },

  // Create new quote
  async createQuote(quoteData: QuoteRequest, accessToken?: string): Promise<ApiResponse<QuoteResponse>> {
    if (!accessToken || !validateToken(accessToken)) {
      return {
        success: false,
        error: 'Unauthorized'
      };
    }
    
    // Validate required fields
    const missingFields: string[] = [];
    if (!quoteData.person.email) missingFields.push('email');
    if (!quoteData.person.zipcode) missingFields.push('zipcode');
    if (!quoteData.person.first_name) missingFields.push('first name');
    if (!quoteData.person.last_name) missingFields.push('last name');
    if (!quoteData.person.dob) missingFields.push('date of birth');
    
    if (missingFields.length > 0) {
      return {
        success: false,
        error: 'Missing required fields',
        errorType: 'missing_fields',
        missingFields
      };
    }
    
    // Check for prefill
    const prefill = checkPrefill(quoteData);
    
    // Use prefill data if available
    let finalPerson = quoteData.person;
    let finalDrivers = quoteData.drivers || [];
    let finalVehicles = quoteData.vehicles || [];
    
    if (prefill.matched && prefill.customer_id) {
      const customer = CUSTOMERS_STORE.get(prefill.customer_id);
      if (customer) {
        // Merge customer data with provided data
        finalPerson = { ...customer.person, ...quoteData.person };
        if (finalDrivers.length === 0) finalDrivers = customer.drivers;
        if (finalVehicles.length === 0) finalVehicles = customer.vehicles;
      }
    }
    
    // Validate we have required data for quote
    if (finalDrivers.length === 0) {
      return {
        success: false,
        error: 'Missing required fields',
        errorType: 'missing_drivers',
        missingFields: ['driver information']
      };
    }
    
    if (finalVehicles.length === 0) {
      return {
        success: false,
        error: 'Missing required fields',
        errorType: 'missing_vehicles',
        missingFields: ['vehicle information']
      };
    }
    
    // Generate quote ID
    const quoteId = `QUOTE-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Calculate premium
    const premiumBreakdown = calculatePremium({
      person: finalPerson,
      drivers: finalDrivers,
      vehicles: finalVehicles,
      bundle: quoteData.bundle
    });
    
    // Determine discounts applied
    const discountsApplied: string[] = [];
    if (finalDrivers.some(d => d.years_licensed > 10)) discountsApplied.push('safe_driver');
    if (finalVehicles.length > 1) discountsApplied.push('multi_car');
    if (finalPerson.home_owner) discountsApplied.push('homeowner');
    if (finalPerson.prior_insurance) discountsApplied.push('prior_insurance');
    
    const quote: QuoteResponse = {
      quote_id: quoteId,
      prefill,
      rated_person: finalPerson,
      rated_drivers: finalDrivers,
      rated_vehicles: finalVehicles,
      discounts_applied: discountsApplied,
      premium_breakdown: premiumBreakdown,
      created_at: new Date().toISOString(),
      next_steps: "Review and accept your quote to begin coverage"
    };
    
    QUOTES_STORE.set(quoteId, quote);
    
    return {
      success: true,
      data: quote
    };
  },

  // Get customer by ID
  async getCustomerById(customerId: string, accessToken?: string): Promise<ApiResponse<Customer>> {
    if (!accessToken || !validateToken(accessToken)) {
      return {
        success: false,
        error: 'Unauthorized'
      };
    }
    
    const customer = CUSTOMERS_STORE.get(customerId);
    if (!customer) {
      return {
        success: false,
        error: 'Customer not found'
      };
    }
    
    return {
      success: true,
      data: customer
    };
  }
};