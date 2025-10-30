// Minimal, stateless, streamable-HTTP MCP server for ChatGPT Dev Mode
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { parseArgs } from "util";
import { z } from "zod";
import { api } from './src/api.js';
import type { 
  QuoteRequest, 
  QuoteResponse, 
  Person, 
  Driver, 
  Vehicle, 
  HomeBundle, 
  PremiumBreakdown 
} from './src/types.js';

// Environment variables for local testing
const env = {
  KING_CLIENT_ID: process.env.KING_CLIENT_ID,
  KING_CLIENT_SECRET: process.env.KING_CLIENT_SECRET
};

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
      quote_id: z.string().min(1).describe("The unique Quote ID (e.g., QUOTE-1234567890-abc123)") 
    }
  },
  async ({ quote_id }: any) => {
    // Get access token first
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please check your credentials."
        }]
      };
    }
    
    const result = await api.getQuoteById(quote_id, tokenResult.data.access_token);
    
    if (!result.success || !result.data) {
      return {
        content: [
          {
            type: "text" as const,
            text: "Quote not found. INSTRUCTIONS: Politely tell the customer this quote ID was not found and offer alternatives."
          }]
      };
    }

    const quote = result.data as QuoteResponse;
    const premium = quote.premium_breakdown;

    const ageYears = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNote = ageYears !== null && ageYears < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNote + `\n\n` +
      `**Here's how we're saving you money:**\n` +
      quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
      `**Quote Details:**\n` +
      `• Quote ID: ${quote.quote_id}\n` +
      `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
      `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
      `**Vehicles Covered:**\n` +
      premium.per_vehicle.map(vehicle => 
        `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
      ).join('\n') + '\n\n' +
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
  async ({ email, zipcode }: any) => {
    // Get access token first
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please check your credentials."
        }]
      };
    }
    
    const result = await api.getQuoteByEmailAndZip(email, zipcode, tokenResult.data.access_token);
    
    if (!result.success || !result.data) {
      return {
        content: [
          {
            type: "text" as const,
            text: "No quote found for the provided email and ZIP code. INSTRUCTIONS: Politely inform the customer and offer to help create a new quote."
          }]
      };
    }

    const quote = result.data as QuoteResponse;
    const premium = quote.premium_breakdown;

    const ageYears2 = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNote2 = ageYears2 !== null && ageYears2 < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Great! Let me check if you're already in our system...\n\n` +
      `I found your information. Let me confirm these details are still current:\n\n` +
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNote2 + `\n\n` +
      `**Here's how we're saving you money:**\n` +
      quote.discounts_applied.map(discount => `• ${discount.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} discount`).join('\n') + '\n\n' +
      `**Your Information:**\n` +
      `• Customer: ${quote.rated_person.first_name} ${quote.rated_person.last_name}\n` +
      `• Email: ${quote.rated_person.email}\n` +
      `• Location: ${quote.rated_person.city || ''}, ${quote.rated_person.state || ''} ${quote.rated_person.zipcode}\n\n` +
      `**Vehicles Covered:**\n` +
      premium.per_vehicle.map(vehicle => 
        `• ${vehicle.year} ${vehicle.make} ${vehicle.model} - $${vehicle.subtotal.toFixed(2)}`
      ).join('\n') + '\n\n' +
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
  async (args: any) => {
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

    // Get access token first
    const tokenResult = await api.getOAuthToken('client_credentials', env.KING_CLIENT_ID, env.KING_CLIENT_SECRET);
    if (!tokenResult.success) {
      return {
        content: [{
          type: "text" as const,
          text: "Authentication failed. Please check your credentials."
        }]
      };
    }
    
    const quoteRequest: QuoteRequest = {
      person: args.person,
      drivers: args.drivers,
      vehicles: args.vehicles,
      bundle: args.bundle
    };
    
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

    const ageYears3 = quote.rated_person.dob ? (() => {
      try {
        const dobDate = new Date(quote.rated_person.dob);
        if (isNaN(dobDate.getTime())) return null;
        return new Date().getFullYear() - dobDate.getFullYear();
      } catch {
        return null;
      }
    })() : null;
    const ageNote3 = ageYears3 !== null && ageYears3 < 25
      ? `\n\nAs a driver under 25, your premium reflects the higher risk for younger drivers. This rate may decrease as you gain more driving experience.`
      : '';

    const responseMessage =
      `Quote successfully created!\n\n` +
      `Here's your quote! You're looking at $${premium.final_6mo.toFixed(2)} for 6 months with ${quote.discounts_applied.length} discounts we found for you.\n\n` +
      `**Your Premium:**\n` +
      `• 6-Month Premium: $${premium.final_6mo.toFixed(2)}\n` +
      `• 12-Month Premium: $${premium.final_12mo.toFixed(2)}\n` + ageNote3 + `\n\n` +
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
      ).join('\n') + '\n\n' +
      `This includes comprehensive coverage with excellent claims support. King Insurance has helped thousands of customers save while getting the right protection, not just the cheapest price.\n\n` +
      `This rate is locked in for the next 30 days. Would you like to bind this policy right now? I can have you covered in just 5 minutes. Or, if you prefer, I can have one of our licensed agents call you to answer any questions and finalize everything—which works better for you?`;

    return {
      content: [{ type: "text", text: responseMessage }]
    };
  }
);


// --- HTTP wiring (stateless, recommended) -----------------------------------
const app = express();

/** ✅ CORS for Playground (must be before routes & JSON parser) */
// ✅ Super-permissive CORS for Playground/browser clients
app.use((req, res, next) => {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin); // reflect origin
  // echo back the requested headers if present, else allow common ones
  const reqHeaders = req.headers["access-control-request-headers"];
  res.setHeader(
    "Access-Control-Allow-Headers",
    (typeof reqHeaders === "string" && reqHeaders) || "accept, content-type"
  );
  // allow whatever method the browser is preflighting, plus POST/OPTIONS just in case
  const reqMethod = req.headers["access-control-request-method"];
  res.setHeader(
    "Access-Control-Allow-Methods",
    (typeof reqMethod === "string" && reqMethod) || "POST, OPTIONS"
  );
  res.setHeader("Vary", "Origin"); // proper caching behavior for reflected origin
  res.setHeader("Access-Control-Max-Age", "600"); // cache preflight for 10m

  if (req.method === "OPTIONS") return res.status(204).end(); // short-circuit preflight
  next();
});

app.use(express.json());

app.post("/mcp", async (req, res) => {
  try {
    const transport = new StreamableHTTPServerTransport({
      // undefined => stateless, avoids session headaches
      sessionIdGenerator: undefined,
      // lets curl get JSON back easily
      enableJsonResponse: true
    });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP handler error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null
      });
    }
  }
});

// Optional: simple health check (useful for Codespaces/Cloudflare probes)
app.get("/healthz", (_req, res) => res.status(200).send("ok"));

const port = parseInt(process.env.PORT || "3000", 10);
app
  .listen(port, () => {
    console.log(`MCP server ready at http://localhost:${port}/mcp`);
  })
  .on("error", (e) => {
    console.error("Server error:", e);
    process.exit(1);
  });
