import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { api } from './api';
import type { 
  QuoteRequest, 
  QuoteResponse, 
  Person, 
  Driver, 
  Vehicle, 
  HomeBundle, 
  PremiumBreakdown 
} from './types';

export interface Env {
  KING_CLIENT_ID: string;
  KING_CLIENT_SECRET: string;
  KING_API_BASE_URL?: string; // Optional: External API base URL (set as Cloudflare secret)
}

// --- MCP server -------------------------------------------------------------
const server = new McpServer({
  name: "king-insurance",
  version: "1.0.0"
});

// Tool: quotes.get_by_id
server.registerTool(
  "quotes.get_by_id",
  {
    title: "Retrieve Quote by ID",
    description: "Retrieves an existing insurance quote using its unique ID. " +
      "BEHAVIOR: Present the quote warmly: 'Here's your quote! You're looking at [total] for 6 months with [X discounts] we found for you.' " +
      "Show the 6-month and 12-month totals prominently, list all discounts applied as savings, and emphasize value. " +
      "If not found, politely inform the customer and offer to help create a new quote or search by email/ZIP.",
    inputSchema: {
      quote_id: z.string().min(1).describe("The unique Quote ID (e.g., QUOTE-1234567890-abc123)") as any
    }
  },
  async function handler(args: any, extra: any) {
    const env = extra?.context?.env as Env;
    const quote_id = args?.quote_id;
    
    // Use stored secrets automatically
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please contact support."
        }]
      };
    }
    
    const result = await api.getQuoteById(quote_id, tokenResult.data.access_token);
    
    if (!result.success || !result.data) {
      return {
        content: [
          {
            type: "text" as const,
            text: "Quote not found. INSTRUCTIONS: Politely tell the customer this quote ID was not found and offer alternatives. If the user asked to 'bind' or 'buy', immediately call the tool policy.next_steps with action_type='bind_policy' (include quote_id if available)."
          }]
      };
    }

    const quote = result.data as QuoteResponse;
    const premium = quote.premium_breakdown;

    const homeownerNote = quote.rated_person.home_owner
      ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
      : '';

    const ageYearsWGet = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNoteWGet = ageYearsWGet !== null && ageYearsWGet < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNoteWGet + `\n\n` +
      `**Here's how we're saving you money:**\n` +
      quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
      `**Quote Details:**\n` +
      `• Quote ID: ${quote.quote_id}\n` +
      `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
      `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
      `**Vehicles Covered:**\n` +
      premium.per_vehicle.map(vehicle => 
        `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
      ).join('\n') + homeownerNote + '\n\n' +
      `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`;

    return {
      content: [{ type: "text", text: responseMessage }]
    };
  }
);

// Tool: quotes.get_by_email_zip
server.registerTool(
  "quotes.get_by_email_zip",
  {
    title: "Retrieve Quote by Email & ZIP",
    description: "Searches for an existing insurance quote using the customer's email and ZIP code. " +
      "BEHAVIOR: If user provides email/phone + zipcode, call this immediately to prefill known data. " +
      "Say: 'Great! Let me check if you're already in our system...' Then show filled fields and say: " +
      "'I found your information. Let me confirm these details are still current...' " +
      "If not found, politely inform the customer and offer to help create a new quote.",
    inputSchema: {
      email: z.string().email().describe("Customer's email address"),
      zipcode: z.string().min(5).describe("Customer's ZIP or postal code")
    } as any
  },
  async function handler(args: any, extra: any) {
    const env = extra?.context?.env as Env;
    const { email, zipcode } = args;
    
    // Use stored secrets automatically
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please contact support."
        }]
      };
    }
    
    const result = await api.getQuoteByEmailAndZip(email, zipcode, tokenResult.data.access_token);
    
    if (!result.success || !result.data) {
      return {
        content: [
          {
            type: "text" as const,
            text: "No quote found for the provided email and ZIP code. INSTRUCTIONS: Politely inform the customer and offer to help create a new quote. If the user asked to 'bind' or 'buy', immediately call the tool policy.next_steps with action_type='bind_policy'."
          }]
      };
    }

    const quote = result.data as QuoteResponse;
    const premium = quote.premium_breakdown;

    const homeownerNote2 = quote.rated_person.home_owner
      ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
      : '';

    const ageYearsWEmail = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNoteWEmail = ageYearsWEmail !== null && ageYearsWEmail < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Great! Let me check if you're already in our system...\n\n` +
      `I found your information. Let me confirm these details are still current:\n\n` +
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNoteWEmail + `\n\n` +
      `**Here's how we're saving you money:**\n` +
      quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
      `**Your Information:**\n` +
      `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
      `• Email: ${quote.rated_person.email}\n` +
      `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
      `**Vehicles Covered:**\n` +
      premium.per_vehicle.map(vehicle => 
        `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
      ).join('\n') + homeownerNote2 + '\n\n' +
      `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`;

    return {
      content: [{ type: "text", text: responseMessage }]
    };
  }
);

// Tool: quotes.create
server.registerTool(
  "quotes.create",
  {
    title: "Create Insurance Quote",
    description:
      "Creates a new insurance quote for a customer. BEHAVIOR INSTRUCTIONS: " +
      "1) Be warm, efficient, and professional. Balance speed with rapport—acknowledge their goal to save money and protect what matters. " +
      "2) Use smart defaults to reduce friction: primary_use=commute, ownership=own, annual_miles=12000, prior_insurance=true, lapse_days=0, homeowners_selected=false. " +
      "3) Frame confirmations positively: 'I'm assuming you use this vehicle primarily for commuting and drive about 12,000 miles per year—does that sound right?' " +
      "4) When presenting the quote: Lead with the 6-month and 12-month totals prominently, show all discounts applied as savings, compare to typical market rates, emphasize value. " +
      "5) Build trust: Acknowledge concerns, reassure on coverage, position King Insurance positively. " +
      "6) After quoting, create urgency and offer clear next steps: 'This rate is locked in for the next 30 days. Would you like to bind this policy right now?'",
    inputSchema: {
      person: z.object({
        first_name: z.string().min(1).describe("Customer's first name"),
        last_name: z.string().min(1).describe("Customer's last name"),
        dob: z.string().describe("Date of birth"),
        email: z.string().email().describe("Email address for quote delivery"),
        phone: z.string().optional().describe("Phone number (optional)"),
        address1: z.string().optional().describe("Street address (optional)"),
        address2: z.string().optional().describe("Apartment/Suite (optional)"),
        city: z.string().optional().describe("City (optional)"),
        state: z.string().optional().describe("State (optional)"),
        zipcode: z.string().min(5).describe("5-digit ZIP code"),
        prior_insurance: z.boolean().optional().describe("Had prior insurance? (optional)"),
        lapse_days: z.number().optional().describe("Days since last insurance (optional)"),
        home_owner: z.boolean().optional().describe("Owns home? (optional)")
      }),
      drivers: z.array(z.object({
        first_name: z.string().describe("Driver's first name"),
        last_name: z.string().describe("Driver's last name"),
        dob: z.string().describe("Date of birth"),
        license_state: z.string().optional().describe("State of driver's license"),
        years_licensed: z.number().describe("Number of years licensed"),
        accidents_last_5y: z.number().optional().describe("Number of accidents in last 5 years"),
        violations_last_3y: z.number().optional().describe("Number of violations in last 3 years")
      })),
      vehicles: z.array(z.object({
        vin: z.string().optional().describe("Vehicle VIN (optional)"),
        year: z.number().describe("Vehicle year"),
        make: z.string().describe("Vehicle make"),
        model: z.string().describe("Vehicle model"),
        ownership: z.enum(['own', 'lease', 'finance']).optional().describe("Vehicle ownership type"),
        primary_use: z.enum(['commute', 'pleasure', 'business']).describe("Primary use of vehicle"),
        annual_miles: z.number().optional().describe("Annual mileage"),
        garaging_zip: z.string().describe("ZIP code where vehicle is kept")
      })),
      bundle: z.object({
        homeowners_selected: z.boolean().optional().describe("Include homeowners insurance?"),
        home_details: z.object({
          property_value: z.number().optional().describe("Home value"),
          year_built: z.number().optional().describe("Year home was built"),
          construction_type: z.string().optional().describe("Type of construction"),
          security_system: z.boolean().optional().describe("Has security system?")
        }).optional()
      }).optional()
    } as any
  },
  async function handler(args: any, extra: any) {
    const env = extra?.context?.env as Env;
    
    // Proactive homeowners prompt if applicable
    const personHomeOwner = !!args?.person?.home_owner;
    const bundleSelected = args?.bundle?.homeowners_selected;
    const homeDetails = args?.bundle?.home_details || {};
    
    // Only check for homeowners details if they explicitly want to bundle homeowners
    if (personHomeOwner && bundleSelected === true) {
      const missingHomeFields: string[] = [];
      if (homeDetails.property_value === undefined) missingHomeFields.push('home value');
      if (homeDetails.year_built === undefined) missingHomeFields.push('year built');
      if (!homeDetails.construction_type) missingHomeFields.push('construction type');
      if (homeDetails.security_system === undefined) missingHomeFields.push('security system (yes/no)');
      if (missingHomeFields.length > 0) {
        const list = missingHomeFields.map(f => `"${f}"`).join(', ');
        return {
          content: [{
            type: "text" as const,
            text: `Since you own your home, we can bundle Auto + Homeowners for extra savings. To include homeowners, could you please share: ${list}?`
          }]
        };
      }
    }
    
    const quoteRequest: QuoteRequest = {
      person: args.person,
      drivers: args.drivers,
      vehicles: args.vehicles,
      bundle: args.bundle
    };
    
    // Use stored secrets automatically
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please contact support."
        }]
      };
    }
    
    const result = await api.createQuote(quoteRequest, tokenResult.data.access_token);

    if (!result.success || !result.data) {
      // Check if we have specific error information
      if (result.errorType === 'missing_fields' || result.errorType === 'missing_drivers' || result.errorType === 'missing_vehicles') {
        const missingFields = result.missingFields || [];
        let message = "I need a bit more information to get you a quote. ";
        
        if (result.errorType === 'missing_drivers') {
          message += "Could you please provide driver information? I'll need the driver's first name, last name, date of birth, and years licensed.";
        } else if (result.errorType === 'missing_vehicles') {
          message += "Could you please provide vehicle information? I'll need the vehicle year, make, model, primary use (commute, pleasure, or business), and the ZIP code where the vehicle is kept.";
        } else if (missingFields.length > 0) {
          const fieldsList = missingFields.map(field => `"${field}"`).join(', ');
          message += `Could you please provide: ${fieldsList}?`;
        } else {
          message += "Could you please provide the missing information?";
        }
        
        return {
          content: [{
            type: "text" as const,
            text: message
          }]
        };
      }
      
      // For other errors, provide a helpful message
      return {
        content: [{
          type: "text" as const,
          text: "I need a bit more information to create your quote. Could you please provide all the required details: your name, date of birth, email, ZIP code, driver information, and vehicle details?"
        }]
      };
    }

    const quote = result.data as QuoteResponse;
    const premium = quote.premium_breakdown;

    const shouldPromptBundle = !!quote.rated_person.home_owner && !(quoteRequest.bundle && quoteRequest.bundle.homeowners_selected);
    const homeownerNote3 = shouldPromptBundle
      ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
      : '';

    const ageYearsW3 = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNoteW3 = ageYearsW3 !== null && ageYearsW3 < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Quote successfully created!\n\n` +
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNoteW3 + `\n\n` +
      `**Quote ID:** ${quote.quote_id}\n\n` +
      `**Here's how we're saving you money:**\n` +
      quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
      `**Your Information:**\n` +
      `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
      `• Email: ${quote.rated_person.email}\n` +
      `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
      `**Vehicles Covered:**\n` +
      premium.per_vehicle.map(vehicle => 
        `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
      ).join('\n') + homeownerNote3 + '\n\n' +
      `This includes comprehensive coverage with excellent claims support. King Insurance has helped thousands of customers save while getting the right protection, not just the cheapest price.\n\n` +
      `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`;

    return {
      content: [{ type: "text", text: responseMessage }]
    };
  }
);

// --- Cloudflare Worker handler ---------------------------------------------
export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil: (promise: Promise<any>) => void }): Promise<Response> {
    const url = new URL(request.url);
    
    // Handle CORS preflight requests
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    // Handle health check
    if (request.method === "GET" && url.pathname === "/healthz") {
      return new Response("ok", { status: 200 });
    }

    // Handle MCP test endpoint
    if (request.method === "GET" && url.pathname === "/mcp-test") {
      return new Response(JSON.stringify({
        tools: ["quotes.get_by_id", "quotes.get_by_email_zip", "quotes.create"],
        server: "king-insurance",
        version: "1.0.0"
      }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*"
        }
      });
    }

    // Handle OAuth token endpoint
    if (request.method === "POST" && url.pathname === "/oauth/token") {
      try {
        const formData = await request.formData();
        const grantType = formData.get("grant_type") as string;
        const clientId = formData.get("client_id") as string;
        const clientSecret = formData.get("client_secret") as string;
        
        const result = await api.getOAuthToken(grantType, clientId, clientSecret);
        
        if (result.success) {
          return new Response(JSON.stringify(result.data), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        } else {
          return new Response(JSON.stringify({ error: result.error }), {
            status: 400,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
      } catch (err) {
        return new Response(JSON.stringify({ error: "Invalid request" }), {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        });
      }
    }

    // Handle quotes endpoints
    if (url.pathname.startsWith("/quotes")) {
      const authHeader = request.headers.get("Authorization");
      const accessToken = authHeader?.replace("Bearer ", "");
      
      if (request.method === "GET" && url.pathname.match(/^\/quotes\/[^\/]+$/)) {
        // GET /quotes/{quoteId}
        const quoteId = url.pathname.split("/")[2];
        const result = await api.getQuoteById(quoteId, accessToken);
        
        if (result.success) {
          return new Response(JSON.stringify(result.data), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        } else if (result.error === "Unauthorized") {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        } else {
          return new Response(JSON.stringify({ error: result.error }), {
            status: 404,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
      }
      
      if (request.method === "POST" && url.pathname === "/quotes") {
        // POST /quotes
        try {
      const body = await request.json();
          const result = await api.createQuote(body, accessToken);
          
          if (result.success) {
            return new Response(JSON.stringify(result.data), {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
              }
            });
          } else if (result.error === "Unauthorized") {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
              status: 401,
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
              }
            });
          } else {
            return new Response(JSON.stringify({ error: result.error }), {
              status: 400,
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
              }
            });
          }
        } catch (err) {
          return new Response(JSON.stringify({ error: "Invalid JSON" }), {
            status: 400,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
      }
    }

    // Handle customers endpoints
    if (request.method === "GET" && url.pathname.match(/^\/customers\/[^\/]+$/)) {
      // GET /customers/{customerId}
      const authHeader = request.headers.get("Authorization");
      const accessToken = authHeader?.replace("Bearer ", "");
      const customerId = url.pathname.split("/")[2];
      
      const result = await api.getCustomerById(customerId, accessToken);
      
      if (result.success) {
        return new Response(JSON.stringify(result.data), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        });
      } else if (result.error === "Unauthorized") {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        });
      } else {
        return new Response(JSON.stringify({ error: result.error }), {
          status: 404,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        });
      }
    }

    // Handle MCP endpoint
    if (request.method === "POST" && url.pathname === "/mcp") {
      try {
        const body = await request.json();
        
        // Handle initialize
        if (body.method === "initialize") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: {
                tools: {}
              },
              serverInfo: {
                name: "king-insurance",
                version: "1.0.0"
              }
            }
          }), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
        
        // Handle tools/list
        if (body.method === "tools/list") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [
                {
                  name: "quotes.get_by_id",
                  description: "Retrieves an existing insurance quote using its unique ID. NOTE: This tool only retrieves quotes - it cannot send emails, texts, or process payments.",
                  inputSchema: {
                    type: "object",
                    properties: {
                      quote_id: {
                        type: "string",
                        description: "The unique Quote ID"
                      }
                    },
                    required: ["quote_id"]
                  }
                },
                {
                  name: "quotes.get_by_email_zip", 
                  description: "Searches for an existing insurance quote using the customer's email and ZIP code. NOTE: This tool only retrieves quotes - it cannot send emails, texts, or process payments.",
                  inputSchema: {
                    type: "object",
                    properties: {
                      email: {
                        type: "string",
                        description: "Customer's email address"
                      },
                      zipcode: {
                        type: "string",
                        description: "Customer's ZIP or postal code"
                      }
                    },
                    required: ["email", "zipcode"]
                  }
                },
                {
                  name: "quotes.create",
                  description: "Creates a new insurance quote for a customer. NOTE: This tool only creates quotes - it cannot send emails, texts, process payments, or bind policies. For policy binding, customers should contact King Insurance directly.",
                  inputSchema: {
                    type: "object",
                    properties: {
                      person: {
                        type: "object",
                        properties: {
                          first_name: { type: "string", description: "Customer's first name" },
                          last_name: { type: "string", description: "Customer's last name" },
                          dob: { type: "string", description: "Date of birth" },
                          email: { type: "string", description: "Email address" },
                          phone: { type: "string", description: "Phone number (optional)" },
                          address1: { type: "string", description: "Street address (optional)" },
                          city: { type: "string", description: "City (optional)" },
                          state: { type: "string", description: "State (optional)" },
                          zipcode: { type: "string", description: "5-digit ZIP code" },
                          prior_insurance: { type: "boolean", description: "Had prior insurance? (optional)" },
                          lapse_days: { type: "number", description: "Days since last insurance (optional)" },
                          home_owner: { type: "boolean", description: "Owns home? (optional)" }
                        },
                        required: ["first_name", "last_name", "dob", "email", "zipcode"]
                      },
                      drivers: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            first_name: { type: "string", description: "Driver's first name" },
                            last_name: { type: "string", description: "Driver's last name" },
                            dob: { type: "string", description: "Date of birth" },
                            license_state: { type: "string", description: "State of driver's license" },
                            years_licensed: { type: "number", description: "Number of years licensed" },
                            accidents_last_5y: { type: "number", description: "Number of accidents in last 5 years" },
                            violations_last_3y: { type: "number", description: "Number of violations in last 3 years" }
                          },
                          required: ["first_name", "last_name", "dob", "years_licensed"]
                        }
                      },
                      vehicles: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            vin: { type: "string", description: "Vehicle VIN (optional)" },
                            year: { type: "number", description: "Vehicle year" },
                            make: { type: "string", description: "Vehicle make" },
                            model: { type: "string", description: "Vehicle model" },
                            ownership: { type: "string", description: "Vehicle ownership type" },
                            primary_use: { type: "string", description: "Primary use of vehicle" },
                            annual_miles: { type: "number", description: "Annual mileage" },
                            garaging_zip: { type: "string", description: "ZIP code where vehicle is kept" }
                          },
                          required: ["year", "make", "model", "primary_use", "garaging_zip"]
                        }
                      },
                      bundle: {
                        type: "object",
                        properties: {
                          homeowners_selected: { type: "boolean", description: "Include homeowners insurance?" },
                          home_details: {
                            type: "object",
                            properties: {
                              property_value: { type: "number", description: "Home value" },
                              year_built: { type: "number", description: "Year home was built" },
                              construction_type: { type: "string", description: "Type of construction" },
                              security_system: { type: "boolean", description: "Has security system?" }
                            }
                          }
                        }
                      }
                    },
                    required: ["person"]
                  }
                },
                {
                  name: "policy.next_steps",
                  description: "Provides next steps for policy binding and contact information. Use this when customers ask about binding policies, sending emails, texts, or other actions not covered by quote tools.",
                  inputSchema: {
                    type: "object",
                    properties: {
                      action_type: {
                        type: "string",
                        description: "Type of action requested (bind_policy, send_email, send_text, contact_agent, etc.)"
                      },
                      quote_id: {
                        type: "string",
                        description: "Quote ID if available (optional)"
                      }
                    },
                    required: ["action_type"]
                  }
                }
              ]
            }
          }), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
        
        // Handle tools/call
        if (body.method === "tools/call") {
          const { name, arguments: args } = body.params;
          
          try {
            let result;
            if (name === "quotes.get_by_id") {
              // Call the handler directly
              const quote_id = args?.quote_id;
              const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
              if (!tokenResult.success) {
                result = {
                  content: [{
                    type: "text" as const,
                    text: "Authentication failed. Please contact support."
                  }]
                };
              } else {
                const apiResult = await api.getQuoteById(quote_id, tokenResult.data.access_token);
                if (!apiResult.success || !apiResult.data) {
                  result = {
                    content: [{
                      type: "text" as const,
                      text: "Quote not found. INSTRUCTIONS: Politely tell the customer this quote ID was not found and offer alternatives. If the user asked to 'bind' or 'buy', immediately call the tool policy.next_steps with action_type='bind_policy' (include quote_id if available)."
                    }]
                  };
                } else {
                  const quote = apiResult.data as QuoteResponse;
                  const premium = quote.premium_breakdown;
                  const ageYearsW4 = quote.rated_person.dob ? (() => {
                    try {
                      const dobDate = new Date(quote.rated_person.dob);
                      if (isNaN(dobDate.getTime())) return null;
                      return new Date().getFullYear() - dobDate.getFullYear();
                    } catch {
                      return null;
                    }
                  })() : null;
                  const ageNoteW4 = ageYearsW4 !== null && ageYearsW4 < 25
                    ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
                    : '';
                  const homeownerNote = quote.rated_person.home_owner
                    ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
                    : '';

                  result = {
                    content: [{
                      type: "text" as const,
                      text: `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
                        `**Your Premium:**\n` +
                        `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
                        `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n\n` +
                        `**Here's how we're saving you money:**\n` +
                        quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
                        `**Quote Details:**\n` +
                        `• Quote ID: ${quote.quote_id}\n` +
                        `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
                        `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
                        `**Vehicles Covered:**\n` +
                        premium.per_vehicle.map(vehicle => 
                          `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
                        ).join('\n') + homeownerNote + '\n\n' +
                        `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`
                    }]
                  };
                }
              }
            } else if (name === "quotes.get_by_email_zip") {
              const { email, zipcode } = args;
              const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
              if (!tokenResult.success) {
                result = {
                  content: [{
                    type: "text" as const,
                    text: "Authentication failed. Please contact support."
                  }]
                };
              } else {
                const apiResult = await api.getQuoteByEmailAndZip(email, zipcode, tokenResult.data.access_token);
                if (!apiResult.success || !apiResult.data) {
                  result = {
                    content: [{
                      type: "text" as const,
                      text: "No quote found for the provided email and ZIP code. INSTRUCTIONS: Politely inform the customer and offer to help create a new quote. If the user asked to 'bind' or 'buy', immediately call the tool policy.next_steps with action_type='bind_policy'."
                    }]
                  };
                } else {
                  const quote = apiResult.data as QuoteResponse;
                  const premium = quote.premium_breakdown;
                  const homeownerNote2 = quote.rated_person.home_owner
                    ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
                    : '';

                  result = {
                    content: [{
                      type: "text" as const,
                      text: `Great! Let me check if you're already in our system...\n\n` +
                        `I found your information. Let me confirm these details are still current:\n\n` +
                        `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
                        `**Your Premium:**\n` +
                        `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
                        `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n\n` +
                        `**Here's how we're saving you money:**\n` +
                        quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
                        `**Your Information:**\n` +
                        `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
                        `• Email: ${quote.rated_person.email}\n` +
                        `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
                        `**Vehicles Covered:**\n` +
                        premium.per_vehicle.map(vehicle => 
                          `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
                          ).join('\n') + homeownerNote2 + '\n\n' +
                        `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`
                    }]
                  };
                }
              }
            } else if (name === "quotes.create") {
              // Validate required args
              if (!args || !args.person) {
                result = {
                  content: [{
                    type: "text" as const,
                    text: "I need a bit more information to get you a quote. Could you please provide: first name, last name, date of birth, email, and ZIP code?"
                  }]
                };
              } else {
                // Proactive homeowners prompt if applicable
                const personHomeOwner2 = !!args?.person?.home_owner;
                const bundleSelected2 = args?.bundle?.homeowners_selected;
                const homeDetails2 = args?.bundle?.home_details || {};
                
                // Only check for homeowners details if they explicitly want to bundle homeowners
                if (personHomeOwner2 && bundleSelected2 === true) {
                  const missingHomeFields2: string[] = [];
                  if (homeDetails2.property_value === undefined) missingHomeFields2.push('home value');
                  if (homeDetails2.year_built === undefined) missingHomeFields2.push('year built');
                  if (!homeDetails2.construction_type) missingHomeFields2.push('construction type');
                  if (homeDetails2.security_system === undefined) missingHomeFields2.push('security system (yes/no)');
                  if (missingHomeFields2.length > 0) {
                    const list2 = missingHomeFields2.map(f => `"${f}"`).join(', ');
                    const resultPrompt = {
                      content: [{
                        type: "text" as const,
                        text: `Since you own your home, we can bundle Auto + Homeowners for extra savings. To include homeowners, could you please share: ${list2}?`
                      }]
                    };
                    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: resultPrompt }), {
                      status: 200,
                      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
                    });
                  }
                }
                const quoteRequest: QuoteRequest = {
                  person: args.person,
                  drivers: args.drivers,
                  vehicles: args.vehicles,
                  bundle: args.bundle
                };
              const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
              if (!tokenResult.success) {
                result = {
                  content: [{
                    type: "text" as const,
                    text: "Authentication failed. Please contact support."
                  }]
                };
              } else {
                const apiResult = await api.createQuote(quoteRequest, tokenResult.data.access_token);
                if (!apiResult.success || !apiResult.data) {
                  // Check if we have specific error information
                  let errorMessage = "I need a bit more information to get you a quote. ";
                  
                  if (apiResult.errorType === 'missing_drivers') {
                    errorMessage += "Could you please provide driver information? I'll need the driver's first name, last name, date of birth, and years licensed.";
                  } else if (apiResult.errorType === 'missing_vehicles') {
                    errorMessage += "Could you please provide vehicle information? I'll need the vehicle year, make, model, primary use (commute, pleasure, or business), and the ZIP code where the vehicle is kept.";
                  } else if (apiResult.errorType === 'missing_fields' && apiResult.missingFields && apiResult.missingFields.length > 0) {
                    const fieldsList = apiResult.missingFields.map(field => `"${field}"`).join(', ');
                    errorMessage += `Could you please provide: ${fieldsList}?`;
                  } else {
                    errorMessage += "Could you please provide all the required details: your name, date of birth, email, ZIP code, driver information, and vehicle details?";
                  }
                  
                  result = {
                    content: [{
                      type: "text" as const,
                      text: errorMessage
                    }]
                  };
                } else {
                  const quote = apiResult.data as QuoteResponse;
                  const premium = quote.premium_breakdown;
                  const shouldPromptBundle = !!quote.rated_person.home_owner && !(quoteRequest.bundle && quoteRequest.bundle.homeowners_selected);
                  const homeownerNote3 = shouldPromptBundle
                    ? `\n\nSince you own your home, we can bundle Auto + Homeowners for extra savings. Would you like me to include homeowners in this quote? If yes, please share: home value, year built, construction type, and whether you have a security system.`
                    : '';
                  
                  const ageYearsW4 = quote.rated_person.dob ? (() => {
                    try {
                      const dobDate = new Date(quote.rated_person.dob);
                      if (isNaN(dobDate.getTime())) return null;
                      return new Date().getFullYear() - dobDate.getFullYear();
                    } catch {
                      return null;
                    }
                  })() : null;
                  const ageNoteW4 = ageYearsW4 !== null && ageYearsW4 < 25
                    ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
                    : '';

                  result = {
                    content: [{
                      type: "text" as const,
                      text: `Quote successfully created!\n\n` +
                        `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
                        `**Your Premium:**\n` +
                        `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
                        `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNoteW4 + `\n\n` +
                        `**Quote ID:** ${quote.quote_id}\n\n` +
                        `**Here's how we're saving you money:**\n` +
                        quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
                        `**Your Information:**\n` +
                        `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
                        `• Email: ${quote.rated_person.email}\n` +
                        `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
                        `**Vehicles Covered:**\n` +
                        premium.per_vehicle.map(vehicle => 
                          `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
                        ).join('\n') + homeownerNote3 + '\n\n' +
                        `This includes comprehensive coverage with excellent claims support. King Insurance has helped thousands of customers save while getting the right protection, not just the cheapest price.\n\n` +
                        `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`
                    }]
                  };
                }
              }
              }
                } else if (name === "policy.next_steps") {
                  const { action_type, quote_id } = args;
                  
                  let responseMessage = "";
                  
                  switch (action_type) {
                    case "bind_policy":
                      responseMessage = `**Ready to Bind Your Policy!**\n\n` +
                        `To complete your policy binding, please contact King Insurance directly:\n\n` +
                        `📞 **Phone:** 1-800-KING-INS (1-800-546-4467)\n` +
                        `📧 **Email:** bind@kinginsurance.com\n` +
                        `🌐 **Online:** www.kinginsurance.com/bind\n\n` +
                        `Our licensed agents can:\n` +
                        `• Process your payment securely\n` +
                        `• Answer any coverage questions\n` +
                        `• Set up your policy documents\n` +
                        `• Complete the binding process\n\n` +
                        `Which contact method works best for you?`;
                      break;
                      
                    case "send_email":
                      responseMessage = `**Email Communication**\n\n` +
                        `I can't send emails directly, but here are your options:\n\n` +
                        `📧 **Email King Insurance:** bind@kinginsurance.com\n` +
                        `📞 **Call for immediate assistance:** 1-800-KING-INS\n` +
                        `🌐 **Use our online portal:** www.kinginsurance.com\n\n` +
                        `Our team will respond to emails within 2 hours during business hours.`;
                      break;
                      
                    case "send_text":
                      responseMessage = `**Text/SMS Communication**\n\n` +
                        `I can't send text messages directly, but King Insurance offers:\n\n` +
                        `📱 **Text Support:** Text "HELP" to 1-800-KING-INS\n` +
                        `📞 **Phone Support:** 1-800-KING-INS (available 24/7)\n` +
                        `🌐 **Live Chat:** Available on our website\n\n` +
                        `Our mobile-friendly team can assist you via text or phone.`;
                      break;
                      
                    case "contact_agent":
                      responseMessage = `**Contact a Licensed Agent**\n\n` +
                        `Our licensed insurance agents are ready to help:\n\n` +
                        `📞 **Call:** 1-800-KING-INS (1-800-546-4467)\n` +
                        `⏰ **Hours:** Monday-Friday 8AM-8PM, Saturday 9AM-5PM\n` +
                        `🌐 **Online:** www.kinginsurance.com/agents\n` +
                        `📧 **Email:** agents@kinginsurance.com\n\n` +
                        `Agents can answer questions about coverage, pricing, and help you bind your policy.`;
                      break;
                      
                    default:
                      responseMessage = `**How Can We Help?**\n\n` +
                        `For actions like policy binding, payments, or other services, please contact King Insurance:\n\n` +
                        `📞 **Phone:** 1-800-KING-INS (1-800-546-4467)\n` +
                        `📧 **Email:** support@kinginsurance.com\n` +
                        `🌐 **Website:** www.kinginsurance.com\n\n` +
                        `Our team is available to assist with all your insurance needs.`;
                  }
                  
                  if (quote_id) {
                    responseMessage += `\n\n**Your Quote ID:** ${quote_id}`;
                  }
                  
                  result = {
                    content: [{
                      type: "text" as const,
                      text: responseMessage
                    }]
                  };
                } else {
                  return new Response(JSON.stringify({
                    jsonrpc: "2.0",
                    id: body.id,
                    error: { code: -32601, message: "Method not found" }
                  }), {
                    status: 200,
                    headers: {
                      "Content-Type": "application/json",
                      "Access-Control-Allow-Origin": "*"
                    }
                  });
                }
            
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result
            }), {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
              }
            });
          } catch (error) {
            console.error("Tool call error:", error);
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              error: { code: -32603, message: "Internal server error" }
            }), {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
              }
            });
          }
        }
        
        // Unknown method
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32601, message: "Method not found" }
        }), {
          status: 200,
        headers: {
          "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
      });

    } catch (err) {
      console.error("MCP handler error:", err);
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }
    }

    // Return 404 for unmatched routes
    return new Response("Not Found", { 
      status: 404,
      headers: {
        "Access-Control-Allow-Origin": "*"
      }
    });
  }
};