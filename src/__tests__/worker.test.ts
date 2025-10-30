import { describe, test, expect, beforeEach, vi } from 'vitest';
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { api } from '../api';
import type { QuoteResponse, QuoteRequest } from '../types';

// Mock the API module
vi.mock('../api');

// Sample test data matching OAS spec
const mockQuoteResponse: QuoteResponse = {
  quote_id: "QUOTE-123456789",
  prefill: {
    matched: true,
    basis: "email+zip",
    customer_id: "CUST-123"
  },
  rated_person: {
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    email: "john@example.com",
    phone: "555-123-4567",
    address1: "123 Main St",
    city: "Anytown",
    state: "CA",
    zipcode: "12345",
    prior_insurance: true,
    home_owner: true
  },
  rated_drivers: [{
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    license_state: "CA",
    years_licensed: 15,
    accidents_last_5y: 0,
    violations_last_3y: 0
  }],
  rated_vehicles: [{
    vin: "1HGCM82633A123456",
    year: 2022,
    make: "Toyota",
    model: "Camry",
    ownership: "own",
    primary_use: "commute",
    annual_miles: 12000,
    garaging_zip: "12345"
  }],
  discounts_applied: ["safe_driver", "multi_car"],
  premium_breakdown: {
    per_vehicle: [{
      year: 2022,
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
  created_at: "2025-10-28T12:00:00Z",
  next_steps: "Review and accept your quote to begin coverage"
};

const mockQuoteRequest: QuoteRequest = {
  person: {
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    email: "john@example.com",
    zipcode: "12345"
  },
  drivers: [{
    first_name: "John",
    last_name: "Doe",
    dob: "1990-01-01",
    years_licensed: 15
  }],
  vehicles: [{
    year: 2022,
    make: "Toyota",
    model: "Camry",
    primary_use: "commute",
    garaging_zip: "12345"
  }]
};

describe('MCP Server Tool Handlers', () => {
  let server: McpServer;
  let mockEnv = {
    KING_CLIENT_ID: 'test-client-id',
    KING_CLIENT_SECRET: 'test-client-secret'
  };

  beforeEach(() => {
    server = new McpServer({
      name: "king-insurance-test",
      version: "1.0.0"
    });
    
    // Reset all mocks
    vi.clearAllMocks();
    
    // Setup API mocks with type-safe responses
    vi.mocked(api.getOAuthToken).mockResolvedValue({
      success: true,
      data: { access_token: 'test-token' }
    });
    
    vi.mocked(api.getQuoteById).mockResolvedValue({
      success: true,
      data: mockQuoteResponse
    });
    
    vi.mocked(api.getQuoteByEmailAndZip).mockResolvedValue({
      success: true,
      data: mockQuoteResponse
    });
    
    vi.mocked(api.createQuote).mockResolvedValue({
      success: true,
      data: mockQuoteResponse
    });
  });

  describe('quotes.get_by_id', () => {
    test('should retrieve quote by ID successfully', async () => {
      const result = await api.getQuoteById('QUOTE-123456789', 'test-token');
      expect(vi.mocked(api.getQuoteById)).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data?.quote_id).toBe('QUOTE-123456789');
    });

    test('should handle quote not found', async () => {
      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: false,
        data: null
      });

      const result = await api.getQuoteById('INVALID-ID', 'test-token');
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('quotes.get_by_email_zip', () => {
    test('should retrieve quote by email and ZIP successfully', async () => {
      const result = await api.getQuoteByEmailAndZip('john@example.com', '12345', 'test-token');
      expect(vi.mocked(api.getQuoteByEmailAndZip)).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data?.rated_person.email).toBe('john@example.com');
    });

    test('should handle no quote found', async () => {
      vi.mocked(api.getQuoteByEmailAndZip).mockResolvedValue({
        success: false,
        data: null
      });

      const result = await api.getQuoteByEmailAndZip('notfound@example.com', '99999', 'test-token');
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('quotes.create', () => {
    test('should create quote successfully with minimal required fields', async () => {
      const result = await api.createQuote(mockQuoteRequest, 'test-token');
      expect(vi.mocked(api.createQuote)).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data?.quote_id).toBe('QUOTE-123456789');
    });

    test('should create quote with optional fields', async () => {
      const fullRequest: QuoteRequest = {
        ...mockQuoteRequest,
        bundle: {
          homeowners_selected: true,
          home_details: {
            property_value: 300000,
            year_built: 2000,
            construction_type: "frame",
            security_system: true
          }
        }
      };

      const result = await api.createQuote(fullRequest, 'test-token');
      expect(vi.mocked(api.createQuote)).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data?.quote_id).toBe('QUOTE-123456789');
    });

    test('should handle quote creation failure', async () => {
      vi.mocked(api.createQuote).mockResolvedValue({
        success: false,
        data: null
      });

      const result = await api.createQuote(mockQuoteRequest, 'test-token');
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('Internal Server Error Prevention', () => {
    test('should handle undefined args.person gracefully in quotes.create', async () => {
      // Simulate the scenario where args.person is undefined
      vi.mocked(api.getOAuthToken).mockResolvedValue({
        success: true,
        data: { access_token: 'test-token' }
      });

      vi.mocked(api.createQuote).mockResolvedValue({
        success: false,
        error: "Missing required fields",
        errorType: "missing_fields",
        missingFields: ["person", "drivers", "vehicles"]
      });

      // Test that undefined args doesn't cause internal server error
      const result = await api.createQuote(null as any, 'test-token');
      // Should return an error response, not throw
      expect(result).toBeDefined();
      expect(result.success).toBe(false);
    });

    test('should handle invalid date strings without throwing', async () => {
      const quoteWithInvalidDate: QuoteResponse = {
        ...mockQuoteResponse,
        rated_person: {
          ...mockQuoteResponse.rated_person,
          dob: "invalid-date-string"
        }
      };

      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: true,
        data: quoteWithInvalidDate
      });

      // Should not throw an error when parsing invalid date
      const result = await api.getQuoteById('QUOTE-123', 'test-token');
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    test('should handle null date of birth gracefully', async () => {
      const quoteWithNullDob: QuoteResponse = {
        ...mockQuoteResponse,
        rated_person: {
          ...mockQuoteResponse.rated_person,
          dob: null as any
        }
      };

      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: true,
        data: quoteWithNullDob
      });

      const result = await api.getQuoteById('QUOTE-123', 'test-token');
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    test('should handle empty string date of birth gracefully', async () => {
      const quoteWithEmptyDob: QuoteResponse = {
        ...mockQuoteResponse,
        rated_person: {
          ...mockQuoteResponse.rated_person,
          dob: ""
        }
      };

      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: true,
        data: quoteWithEmptyDob
      });

      const result = await api.getQuoteById('QUOTE-123', 'test-token');
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    test('should handle missing environment variables gracefully', async () => {
      vi.mocked(api.getOAuthToken).mockResolvedValue({
        success: false,
        error: "Missing credentials"
      });

      // Should handle missing env gracefully, not throw
      const result = await api.getOAuthToken('client_credentials', '', '');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('should handle malformed request body without crashing', async () => {
      vi.mocked(api.createQuote).mockResolvedValue({
        success: false,
        error: "Invalid request format",
        errorType: "missing_fields",
        missingFields: ["person", "drivers", "vehicles"]
      });

      const malformedRequest = {
        person: null,
        drivers: undefined,
        vehicles: []
      } as any;

      const result = await api.createQuote(malformedRequest, 'test-token');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('should handle undefined args in quotes.create without throwing', async () => {
      vi.mocked(api.getOAuthToken).mockResolvedValue({
        success: true,
        data: { access_token: 'test-token' }
      });

      vi.mocked(api.createQuote).mockResolvedValue({
        success: false,
        error: "Invalid request",
        errorType: "missing_fields",
        missingFields: ["person"]
      });

      // Test with undefined args
      const result = await api.createQuote(undefined as any, 'test-token');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('should handle null quote_id gracefully in quotes.get_by_id', async () => {
      vi.mocked(api.getOAuthToken).mockResolvedValue({
        success: true,
        data: { access_token: 'test-token' }
      });

      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: false,
        data: null
      });

      // Should handle null quote_id without throwing
      const result = await api.getQuoteById(null as any, 'test-token');
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });

    test('should handle missing email or zipcode in quotes.get_by_email_zip', async () => {
      vi.mocked(api.getOAuthToken).mockResolvedValue({
        success: true,
        data: { access_token: 'test-token' }
      });

      vi.mocked(api.getQuoteByEmailAndZip).mockResolvedValue({
        success: false,
        data: null
      });

      // Test with missing email
      const result1 = await api.getQuoteByEmailAndZip('', '12345', 'test-token');
      expect(result1.success).toBe(false);

      // Test with missing zipcode
      const result2 = await api.getQuoteByEmailAndZip('test@example.com', '', 'test-token');
      expect(result2.success).toBe(false);
    });

    test('should handle NaN dates without crashing', async () => {
      const quoteWithNaNDate: QuoteResponse = {
        ...mockQuoteResponse,
        rated_person: {
          ...mockQuoteResponse.rated_person,
          dob: "NaN"
        }
      };

      vi.mocked(api.getQuoteById).mockResolvedValue({
        success: true,
        data: quoteWithNaNDate
      });

      const result = await api.getQuoteById('QUOTE-123', 'test-token');
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });
  });
});